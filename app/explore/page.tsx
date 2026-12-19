"use client";

/**
 * 报告库：在线生成已关闭，报告由管理员批量预生成存库，
 * 打开即读；无存档的股票提示联系管理员申请。
 */

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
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
  const [query, setQuery] = useState("");
  const [reports, setReports] = useState<StoredReportMeta[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // 加载失败与真空库分开：失败时保留重试入口，不误报「暂无报告」
  const loadReports = useCallback(() => {
    setLoadFailed(false);
    setReports(null);
    fetch("/api/reports")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => {
        if (data?.status === "ok") setReports(data.reports ?? []);
        else setLoadFailed(true);
      })
      .catch(() => setLoadFailed(true));
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  // 按代码 / 公司名 / 一句话结论筛选；多个关键词需全部命中
  const filtered = useMemo(() => {
    if (!reports) return [];
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (terms.length === 0) return reports;
    return reports.filter((r) => {
      const haystack = `${r.ticker} ${r.companyName} ${r.oneLiner}`.toLowerCase();
      return terms.every((term) => haystack.includes(term));
    });
  }, [reports, query]);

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
      {loadFailed && (
        <div className="queued" role="alert">
          {t.libraryLoadFailed}{" "}
          <button type="button" className="btn" onClick={loadReports}>
            {t.libraryRetry}
          </button>
        </div>
      )}
      {!loadFailed && reports === null && (
        <p className="subtitle" role="status">
          {t.libraryLoading}
        </p>
      )}
      {reports !== null && reports.length === 0 && (
        <p className="subtitle">{t.libraryEmpty}</p>
      )}
      {reports !== null && reports.length > 0 && (
        <>
          <div className="library-tools">
            <input
              className="input library-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.librarySearchPlaceholder}
              aria-label={t.librarySearchLabel}
              autoCapitalize="off"
              autoCorrect="off"
            />
            {query.trim() && (
              <button
                type="button"
                className="btn"
                onClick={() => setQuery("")}
              >
                {t.libraryClear}
              </button>
            )}
          </div>
          <p className="library-count" role="status" aria-live="polite">
            {t.libraryCount(filtered.length, reports.length)}
          </p>
          {filtered.length === 0 && (
            <p className="subtitle">{t.libraryNoMatch(query.trim())}</p>
          )}
        </>
      )}
      <div className="report-library">
        {filtered.map((r) => (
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
