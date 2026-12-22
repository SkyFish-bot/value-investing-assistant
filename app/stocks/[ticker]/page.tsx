"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import ReportSections from "@/components/ReportSections";
import StockInfo from "@/components/StockInfo";
import CompanyProfile from "@/components/CompanyProfile";
import { getSeedStock, placeholderStock } from "@/lib/data";
import { localizeStock } from "@/lib/data-en";
import { sectionTitle, useI18n } from "@/lib/i18n";
import type { ResearchApiResponse, ResearchReport } from "@/lib/report";
import { loadReportHistory, saveReport } from "@/lib/subscriptions";

export default function StockDetailPage({
  params,
}: {
  params: Promise<{ ticker: string }>;
}) {
  const { ticker } = use(params);
  const { lang, t } = useI18n();
  const [report, setReport] = useState<ResearchReport | null>(null);
  const [versionCount, setVersionCount] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [justUpdated, setJustUpdated] = useState(false);

  useEffect(() => {
    const history = loadReportHistory(ticker);
    setReport(history[0] ?? null);
    setVersionCount(history.length);
    setLoaded(true);
    // 数据库有更新的存档时以数据库为准（跨设备同步）
    fetch(`/api/reports?ticker=${encodeURIComponent(ticker.toUpperCase())}`)
      .then((r) => r.json())
      .then((data) => {
        if (data?.status !== "ok" || !data.report) return;
        const localLatest = history[0]?.generatedAt ?? "";
        if (data.report.generatedAt >= localLatest) {
          setReport(data.report);
          saveReport(data.report);
        }
        const all = new Set([
          ...history.map((h) => h.generatedAt),
          ...(data.versions ?? []),
        ]);
        setVersionCount(all.size);
      })
      .catch(() => {});
  }, [ticker]);

  // 更新/生成报告：新版存为最新版本，旧版保留在历史里供日后对比
  async function handleUpdate() {
    const symbol = ticker.toUpperCase();
    const confirmText = report
      ? t.updateConfirm(symbol)
      : t.generateConfirm(symbol);
    if (!window.confirm(confirmText)) return;
    setUpdating(true);
    setUpdateError(null);
    setJustUpdated(false);
    try {
      const res = await fetch("/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticker: symbol, force: true }),
      });
      const data = (await res.json()) as ResearchApiResponse;
      if (data.status === "ok") {
        const count = saveReport(data.report);
        setReport(data.report);
        setVersionCount(count > 0 ? count : versionCount + 1);
        setJustUpdated(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        setUpdateError(data.message);
      }
    } catch {
      setUpdateError(t.requestFailed);
    } finally {
      setUpdating(false);
    }
  }

  // 在线生成已关闭：无存档时提示联系管理员
  const updateButton = report ? null : (
    <span className="badge badge-neutral">
      {t.noReportYet(ticker.toUpperCase())}
    </span>
  );

  const updateStatus = (
    <>
      {updating && (
        <div className="queued" role="status">
          <strong>
            <span className="spinner" aria-hidden="true" />
            {t.researchingTitle(ticker.toUpperCase())}
          </strong>
          {t.researchingDesc}
        </div>
      )}
      {updateError && (
        <p className="alert" role="alert">
          {updateError}
        </p>
      )}
      {justUpdated && !updating && (
        <div className="queued" role="status">
          <strong>{t.updateDone}</strong>
          {t.versionCount(versionCount)}
        </div>
      )}
    </>
  );

  const healthWord = (health: string) =>
    health === "强化"
      ? t.healthStrengthening
      : health === "动摇"
        ? t.healthWeakening
        : t.healthNeutral;

  // 已生成深度研究报告时，论文档案以报告为准，覆盖种子占位
  if (loaded && report) {
    return (
      <>
        <Link href="/" className="back-link">
          {t.backToSubs}
        </Link>
        <section className="card detail-head">
          <div className="stock-head">
            <span className="ticker">{report.ticker}</span>
            <span className="company">{report.companyName}</span>
            <span className="badge badge-neutral">{t.deepReport}</span>
            <span className="spacer" />
            {updateButton}
          </div>
          <p className="one-liner">{report.oneLiner}</p>
          <p className="health-reason">
            {t.generatedAt}{" "}
            {new Date(report.generatedAt).toLocaleString(
              lang === "en" ? "en-US" : "zh-CN",
            )}{" "}
            · {t.estCost} ${report.totalEstimatedCostUsd.toFixed(3)} ·{" "}
            {t.versionCount(versionCount)}
          </p>
          {updateStatus}
          {(() => {
            // 已存档报告里可能有停用 XBRL 标签的多年旧值（如 PAYS 现金
            // 截至 2021 年）：比最新科目旧 2 年以上的直接不展示
            const dates = report.financials
              .map((f) => f.basis.match(/\d{4}-\d{2}-\d{2}/)?.[0])
              .filter((d): d is string => Boolean(d))
              .sort();
            const newest = dates.at(-1);
            const fresh = report.financials.filter((f) => {
              const d = f.basis.match(/\d{4}-\d{2}-\d{2}/)?.[0];
              return (
                !d ||
                !newest ||
                Date.parse(newest) - Date.parse(d) <= 730 * 86400000
              );
            });
            return fresh.length > 0 ? (
              <div className="metrics">
                {fresh.map((f) => (
                  <div className="metric" key={f.label}>
                    <div className="metric-label">
                      {f.label}（{f.basis}）
                    </div>
                    <div className="metric-value">{f.value}</div>
                  </div>
                ))}
              </div>
            ) : null;
          })()}
        </section>
        <CompanyProfile ticker={report.ticker} />
        <StockInfo ticker={report.ticker} />
        <ReportSections report={report} />
        <p className="source-note">
          {report.financialsNote} {t.reportNote} {t.reportLangNote}
        </p>
      </>
    );
  }

  const seed = getSeedStock(ticker);
  const stock = localizeStock(seed ?? placeholderStock(ticker), lang);
  const isSeed = Boolean(seed);

  return (
    <>
      <Link href="/" className="back-link">
        {t.backToSubs}
      </Link>

      <section className="card detail-head">
        <div className="stock-head">
          <span className="ticker">{stock.ticker}</span>
          <span className="company">{stock.name}</span>
          <span className={`badge badge-${stock.health}`}>
            {t.thesisPrefix}
            {healthWord(stock.health)}
          </span>
          <span className="spacer" />
          {updateButton}
        </div>
        <p className="one-liner">{stock.oneLiner}</p>
        <p className="health-reason">{stock.healthReason}</p>
        {updateStatus}

        {stock.latestChange ? (
          <div className="change">
            <div className="change-meta">
              {t.latestChange} · {stock.latestChange.date} · {t.affects}「
              {stock.latestChange.dimension}」
            </div>
            {stock.latestChange.text}
          </div>
        ) : (
          <div className="change change-calm">{t.calmShort}</div>
        )}

        {stock.keyMetrics.length > 0 && (
          <div className="metrics">
            {stock.keyMetrics.map((m) => (
              <div className="metric" key={m.label}>
                <div className="metric-label">{m.label}</div>
                <div className="metric-value">{m.value}</div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="thesis-grid">
        {stock.thesis.map((section) => (
          <section className="card thesis-section" key={section.title}>
            <h2>
              {sectionTitle(section.title, lang)}
              {section.pending && (
                <span className="pending-tag">{t.pendingResearch}</span>
              )}
            </h2>
            <p
              className={
                section.pending &&
                (section.body === "待深度研究" ||
                  section.body === "Pending deep research")
                  ? "pending-body"
                  : undefined
              }
            >
              {section.body}
            </p>
          </section>
        ))}
      </div>

      <p className="source-note">{isSeed ? t.seedNote : t.placeholderNote}</p>
    </>
  );
}
