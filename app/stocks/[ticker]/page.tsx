"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import ReportSections from "@/components/ReportSections";
import { getSeedStock, placeholderStock } from "@/lib/data";
import { localizeStock } from "@/lib/data-en";
import { sectionTitle, useI18n } from "@/lib/i18n";
import type { ResearchReport } from "@/lib/report";
import { loadReport } from "@/lib/subscriptions";

export default function StockDetailPage({
  params,
}: {
  params: Promise<{ ticker: string }>;
}) {
  const { ticker } = use(params);
  const { lang, t } = useI18n();
  const [report, setReport] = useState<ResearchReport | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setReport(loadReport(ticker));
    setLoaded(true);
  }, [ticker]);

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
          </div>
          <p className="one-liner">{report.oneLiner}</p>
          <p className="health-reason">
            {t.generatedAt}{" "}
            {new Date(report.generatedAt).toLocaleString(
              lang === "en" ? "en-US" : "zh-CN",
            )}{" "}
            · {t.estCost} ${report.totalEstimatedCostUsd.toFixed(3)}
          </p>
          {report.financials.length > 0 && (
            <div className="metrics">
              {report.financials.map((f) => (
                <div className="metric" key={f.label}>
                  <div className="metric-label">
                    {f.label}（{f.basis}）
                  </div>
                  <div className="metric-value">{f.value}</div>
                </div>
              ))}
            </div>
          )}
        </section>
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
        </div>
        <p className="one-liner">{stock.oneLiner}</p>
        <p className="health-reason">{stock.healthReason}</p>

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
