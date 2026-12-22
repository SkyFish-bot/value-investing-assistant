"use client";

/** 我的订阅：本机订阅列表，点开看报告，可取消订阅。 */

import Link from "next/link";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import {
  getUserCode,
  loadSubscriptions,
  pullSubscriptions,
  pushSubscriptions,
  saveSubscriptions,
  setUserCode,
} from "@/lib/subscriptions";

export default function SubscriptionsPage() {
  const { t } = useI18n();
  const [subs, setSubs] = useState<string[]>([]);
  const [code, setCode] = useState("");
  const [codeDraft, setCodeDraft] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeIsError, setNoticeIsError] = useState(false);
  const [meta, setMeta] = useState<
    Record<string, { companyName: string; oneLiner: string }>
  >({});

  useEffect(() => {
    const c = getUserCode();
    setCode(c);
    setSubs(loadSubscriptions());
    // 云端有存档则以云端为准；没有则把本机列表推上去建档
    pullSubscriptions(c).then((remote) => {
      if (remote) setSubs(remote);
      else if (remote === null) pushSubscriptions(c, loadSubscriptions());
    });
    fetch("/api/reports")
      .then((r) => r.json())
      .then((data) => {
        if (data?.status === "ok") {
          const m: Record<string, { companyName: string; oneLiner: string }> =
            {};
          for (const r of data.reports ?? []) m[r.ticker] = r;
          setMeta(m);
        }
      })
      .catch(() => {});
  }, []);

  function unsubscribe(ticker: string) {
    const next = subs.filter((s) => s !== ticker);
    setSubs(next);
    saveSubscriptions(next);
    pushSubscriptions(code, next);
  }

  async function applyCode(e: React.FormEvent) {
    e.preventDefault();
    const c = codeDraft.trim().toUpperCase();
    if (!/^[A-Z0-9]{6,16}$/.test(c)) {
      // 格式不对要明说，不能静默无反应（用户会以为已恢复）
      setNotice(t.userCodeInvalid);
      setNoticeIsError(true);
      return;
    }
    setUserCode(c);
    setCode(c);
    const remote = await pullSubscriptions(c);
    if (remote === undefined) {
      setNotice(t.requestFailed);
      setNoticeIsError(true);
      return;
    }
    setSubs(remote ?? []);
    if (!remote) {
      saveSubscriptions([]);
      pushSubscriptions(c, []);
    }
    setNotice(t.userCodeApplied);
    setNoticeIsError(false);
  }

  return (
    <main className="page">
      <h1 className="page-title">{t.subscriptionsTitle}</h1>
      <p className="page-subtitle">{t.subscriptionsSubtitle}</p>
      <section className="card stock-info-card">
        <div className="stock-head">
          <strong>{t.userCodeLabel}</strong>
          <span className="ticker">{code}</span>
        </div>
        <p className="health-reason">{t.userCodeDesc}</p>
        <form className="add-row" onSubmit={applyCode}>
          <input
            className="input"
            value={codeDraft}
            onChange={(e) => {
              setCodeDraft(e.target.value);
              if (noticeIsError) {
                setNotice(null);
                setNoticeIsError(false);
              }
            }}
            placeholder={t.userCodePlaceholder}
            autoCapitalize="characters"
            autoCorrect="off"
            aria-invalid={noticeIsError || undefined}
            aria-describedby={notice ? "user-code-notice" : undefined}
          />
          <button type="submit" className="btn">
            {t.userCodeApply}
          </button>
        </form>
        {notice && (
          <div
            id="user-code-notice"
            className="queued"
            role={noticeIsError ? "alert" : "status"}
          >
            {notice}
          </div>
        )}
      </section>
      {subs.length === 0 && (
        <div className="queued" role="status">
          <p>{t.subscriptionsEmpty}</p>
          <p className="add-row" style={{ marginTop: 12, flexWrap: "wrap" }}>
            <Link href="/screen" className="btn">
              {t.navScreen}
            </Link>
            <Link href="/explore" className="btn">
              {t.navExplore}
            </Link>
          </p>
        </div>
      )}
      <div className="report-library">
        {subs.map((ticker) => (
          <div key={ticker} className="card report-library-item">
            <div className="stock-head">
              <Link href={`/stocks/${ticker}`} className="ticker">
                {ticker}
              </Link>
              <span className="company">{meta[ticker]?.companyName ?? ""}</span>
              <span className="spacer" />
              <button
                type="button"
                className="btn screen-btn"
                onClick={() => unsubscribe(ticker)}
              >
                {t.unsubscribe}
              </button>
            </div>
            {meta[ticker]?.oneLiner && (
              <p className="one-liner">{meta[ticker].oneLiner}</p>
            )}
          </div>
        ))}
      </div>
    </main>
  );
}
