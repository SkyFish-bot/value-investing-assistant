"use client";

/** 我的订阅：本机订阅列表，点开看报告，可取消订阅。 */

import Link from "next/link";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { loadSubscriptions, saveSubscriptions } from "@/lib/subscriptions";

export default function SubscriptionsPage() {
  const { t } = useI18n();
  const [subs, setSubs] = useState<string[]>([]);
  const [meta, setMeta] = useState<
    Record<string, { companyName: string; oneLiner: string }>
  >({});

  useEffect(() => {
    setSubs(loadSubscriptions());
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
  }

  return (
    <main className="page">
      <h1 className="page-title">{t.subscriptionsTitle}</h1>
      <p className="page-subtitle">{t.subscriptionsSubtitle}</p>
      {subs.length === 0 && (
        <div className="queued" role="status">
          {t.subscriptionsEmpty}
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
