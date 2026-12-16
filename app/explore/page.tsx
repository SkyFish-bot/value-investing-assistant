"use client";

/**
 * 报告库：在线生成已关闭，报告由管理员批量预生成存库，
 * 打开即读；无存档的股票提示联系管理员申请。
 */

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";

interface StoredReportMeta {
  ticker: string;
  companyName: string;
  oneLiner: string;
  generatedAt: string;
}

export default function ExplorePage() {
  return (
    <Suspense>
      <ExploreInner />
    </Suspense>
  );
}

function ExploreInner() {
  const { lang, t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [draft, setDraft] = useState("");
  const [reports, setReports] = useState<StoredReportMeta[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/reports")
      .then((r) => r.json())
      .then((data) => {
        if (data?.status === "ok") setReports(data.reports ?? []);
        else setReports([]);
      })
      .catch(() => setReports([]));
  }, []);

  // 从筛选页点过来时预填代码；有存档直接打开报告
  useEffect(() => {
    const preset = searchParams.get("ticker");
    if (preset) {
      setDraft(preset.toUpperCase());
      openTicker(preset.toUpperCase());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  async function openTicker(ticker: string) {
    setNotice(null);
    try {
      const res = await fetch(
        `/api/reports?ticker=${encodeURIComponent(ticker)}`,
      );
      const data = await res.json();
      if (data?.status === "ok" && data.report) {
        router.push(`/stocks/${ticker}`);
      } else {
        setNotice(t.noReportYet(ticker));
      }
    } catch {
      setNotice(t.requestFailed);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const ticker = draft.trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(ticker)) {
      setNotice(t.noticeBadTicker);
      return;
    }
    openTicker(ticker);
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
          />
          <button type="submit" className="btn btn-primary">
            {t.research}
          </button>
        </form>
        {notice && (
          <div className="queued" role="status">
            {notice}
          </div>
        )}
      </section>

      <h2 style={{ marginTop: 22 }}>{t.reportLibrary}</h2>
      {reports === null && <p className="subtitle">{t.libraryLoading}</p>}
      {reports !== null && reports.length === 0 && (
        <p className="subtitle">{t.libraryEmpty}</p>
      )}
      <div className="report-library">
        {(reports ?? []).map((r) => (
          <Link
            key={r.ticker}
            href={`/stocks/${r.ticker}`}
            className="card report-library-item"
          >
            <div className="stock-head">
              <span className="ticker">{r.ticker}</span>
              <span className="company">{r.companyName}</span>
              <span className="spacer" />
              <span className="health-reason">
                {new Date(r.generatedAt).toLocaleDateString(
                  lang === "en" ? "en-US" : "zh-CN",
                )}
              </span>
            </div>
            <p className="one-liner">{r.oneLiner}</p>
          </Link>
        ))}
      </div>
    </>
  );
}
