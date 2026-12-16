"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import ReportSections from "@/components/ReportSections";
import StockInfo from "@/components/StockInfo";
import { useI18n } from "@/lib/i18n";
import type { ResearchApiResponse, ResearchReport } from "@/lib/report";
import {
  loadSubscriptions,
  saveReport,
  saveSubscriptions,
} from "@/lib/subscriptions";

type Phase =
  | { kind: "idle" }
  | { kind: "loading"; ticker: string }
  | { kind: "not_configured"; message: string }
  | { kind: "error"; message: string }
  | {
      kind: "done";
      report: ResearchReport;
      subscribed: boolean;
      savedAsVersion: boolean;
      cached: boolean;
    };

export default function ExplorePage() {
  return (
    <Suspense>
      <ExploreInner />
    </Suspense>
  );
}

function ExploreInner() {
  const { lang, t } = useI18n();
  const searchParams = useSearchParams();
  const [draft, setDraft] = useState("");
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });

  // 从筛选页点「深度研究」跳过来时预填代码（不自动开跑，避免误花钱）
  useEffect(() => {
    const preset = searchParams.get("ticker");
    if (preset) setDraft(preset.toUpperCase());
  }, [searchParams]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await runResearch(draft.trim().toUpperCase(), false);
  }

  async function runResearch(ticker: string, force: boolean) {
    if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(ticker)) {
      setPhase({ kind: "error", message: t.noticeBadTicker });
      return;
    }
    setPhase({ kind: "loading", ticker });
    try {
      const res = await fetch("/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticker, force }),
      });
      const data = (await res.json()) as ResearchApiResponse;
      if (data.status === "ok") {
        const alreadySubscribed = loadSubscriptions().includes(
          data.report.ticker,
        );
        // 已订阅的股票重新研究 = 更新报告：自动存为最新版本，旧版保留
        if (alreadySubscribed) saveReport(data.report);
        setPhase({
          kind: "done",
          report: data.report,
          subscribed: alreadySubscribed,
          savedAsVersion: alreadySubscribed && !data.cached,
          cached: Boolean(data.cached),
        });
      } else if (data.status === "not_configured") {
        setPhase({ kind: "not_configured", message: data.message });
      } else {
        setPhase({ kind: "error", message: data.message });
      }
    } catch {
      setPhase({ kind: "error", message: t.requestFailed });
    }
  }

  function handleSubscribe(report: ResearchReport) {
    const subs = loadSubscriptions();
    if (!subs.includes(report.ticker)) {
      saveSubscriptions([...subs, report.ticker]);
    }
    saveReport(report);
    setPhase({
      kind: "done",
      report,
      subscribed: true,
      savedAsVersion: false,
      cached: phase.kind === "done" ? phase.cached : false,
    });
  }

  return (
    <>
      <h1 className="page-title">{t.exploreTitle}</h1>
      <p className="page-subtitle">{t.exploreSubtitle}</p>

      <section className="card explore-card">
        <form className="add-row" onSubmit={handleSubmit}>
          <input
            className="input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t.explorePlaceholder}
            aria-label={t.tickerLabel}
            autoCapitalize="characters"
            autoCorrect="off"
            disabled={phase.kind === "loading"}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={phase.kind === "loading"}
          >
            {phase.kind === "loading" ? t.researching : t.research}
          </button>
        </form>

        {phase.kind === "loading" && (
          <div className="queued" role="status">
            <strong>
              <span className="spinner" aria-hidden="true" />
              {t.researchingTitle(phase.ticker)}
            </strong>
            {t.researchingDesc}
          </div>
        )}

        {phase.kind === "not_configured" && (
          <div className="queued" role="status">
            <strong>{t.notEnabled}</strong>
            {phase.message}
          </div>
        )}

        {phase.kind === "error" && (
          <p className="alert" role="alert">
            {phase.message}
          </p>
        )}

        <ol className="steps">
          <li>{t.step1}</li>
          <li>{t.step2}</li>
          <li>{t.step3}</li>
        </ol>
      </section>

      {phase.kind === "done" && (
        <ReportView
          report={phase.report}
          subscribed={phase.subscribed}
          savedAsVersion={phase.savedAsVersion}
          cached={phase.cached}
          lang={lang}
          onSubscribe={() => handleSubscribe(phase.report)}
          onRegenerate={() => runResearch(phase.report.ticker, true)}
        />
      )}
    </>
  );
}

function ReportView({
  report,
  subscribed,
  savedAsVersion,
  cached,
  lang,
  onSubscribe,
  onRegenerate,
}: {
  report: ResearchReport;
  subscribed: boolean;
  savedAsVersion: boolean;
  cached: boolean;
  lang: "zh" | "en";
  onSubscribe: () => void;
  onRegenerate: () => void;
}) {
  const { t } = useI18n();
  return (
    <>
      <section className="card detail-head" style={{ marginTop: 16 }}>
        <div className="stock-head">
          <span className="ticker">{report.ticker}</span>
          <span className="company">{report.companyName}</span>
          <span className="spacer" />
          {subscribed ? (
            <Link href={`/stocks/${report.ticker}`} className="btn btn-primary">
              {t.subscribedOpen}
            </Link>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={onSubscribe}
            >
              {t.subscribeOneClick}
            </button>
          )}
        </div>
        <p className="one-liner">{report.oneLiner}</p>
        {savedAsVersion && (
          <p className="health-reason">{t.savedAsNewVersion}</p>
        )}
        {cached && (
          <p className="health-reason">
            {t.cachedReport}{" "}
            <button type="button" className="btn" onClick={onRegenerate}>
              {t.regenerate}
            </button>
          </p>
        )}
        <p className="health-reason">
          {t.generatedAt}{" "}
          {new Date(report.generatedAt).toLocaleString(
            lang === "en" ? "en-US" : "zh-CN",
          )}{" "}
          · {t.estCost} ${report.totalEstimatedCostUsd.toFixed(3)}（
          {report.usage
            .map(
              (u) =>
                `${u.step} ${u.model} ${t.tokensIn} ${u.promptTokens.toLocaleString()} / ${t.tokensOut} ${u.outputTokens.toLocaleString()} token，$${u.estimatedCostUsd.toFixed(3)}`,
            )
            .join(lang === "en" ? "; " : "；")}
          ）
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
        <p className="source-note">
          {report.financialsNote} {t.reportLangNote}
        </p>
      </section>

      <StockInfo ticker={report.ticker} />
      <ReportSections report={report} />

      {report.sources.length > 0 && (
        <section className="card sources-card">
          <h2>{t.allSources}</h2>
          <ul className="claim-list">
            {report.sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
