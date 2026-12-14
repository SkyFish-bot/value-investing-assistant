"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getSeedStock, placeholderStock, type Stock } from "@/lib/data";
import { localizeStock } from "@/lib/data-en";
import { useI18n, type Dict } from "@/lib/i18n";
import {
  DEFAULT_SUBSCRIPTIONS,
  loadSubscriptions,
  saveSubscriptions,
} from "@/lib/subscriptions";

function healthLabel(stock: Stock, t: Dict): string {
  const word =
    stock.health === "强化"
      ? t.healthStrengthening
      : stock.health === "动摇"
        ? t.healthWeakening
        : t.healthNeutral;
  return `${t.thesisPrefix}${word}`;
}

function PulseIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 12h4l2.5-6 4 12L16 12h5" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" opacity="0.45" />
      <path d="m8.5 12.2 2.4 2.4 4.6-5" />
    </svg>
  );
}

function EmptyIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5v13Z" />
      <path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5" />
    </svg>
  );
}

function StockCard({
  stock,
  onRemove,
}: {
  stock: Stock;
  onRemove: (ticker: string) => void;
}) {
  const { t } = useI18n();
  return (
    <article className={`card stock-card health-${stock.health}`}>
      <div className="stock-head">
        <Link href={`/stocks/${stock.ticker}`} className="ticker">
          {stock.ticker}
        </Link>
        <span className="company">{stock.name}</span>
        <span className={`badge badge-${stock.health}`}>
          {healthLabel(stock, t)}
        </span>
        <span className="spacer" />
        <button
          type="button"
          className="btn btn-ghost-danger"
          onClick={() => onRemove(stock.ticker)}
          aria-label={`${t.unsubscribe} ${stock.ticker}`}
        >
          {t.unsubscribe}
        </button>
      </div>

      <Link href={`/stocks/${stock.ticker}`}>
        <p className="one-liner">{stock.oneLiner}</p>
        <p className="health-reason">{stock.healthReason}</p>

        {stock.latestChange ? (
          <div className="change">
            <div className="change-meta">
              <PulseIcon />
              {t.latestChange} · {stock.latestChange.date} · {t.affects}「
              {stock.latestChange.dimension}」
            </div>
            {stock.latestChange.text}
          </div>
        ) : (
          <div className="change change-calm">
            <CheckIcon />
            {t.calmText}
          </div>
        )}
      </Link>
    </article>
  );
}

export default function HomePage() {
  const { lang, t } = useI18n();
  const [tickers, setTickers] = useState<string[]>(DEFAULT_SUBSCRIPTIONS);
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setTickers(loadSubscriptions());
  }, []);

  function update(next: string[]) {
    setTickers(next);
    saveSubscriptions(next);
  }

  function handleRemove(ticker: string) {
    update(tickers.filter((x) => x !== ticker));
    setNotice(t.noticeUnsubscribed(ticker));
  }

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const ticker = draft.trim().toUpperCase();
    if (!ticker) return;
    if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(ticker)) {
      setNotice(t.noticeBadTicker);
      return;
    }
    if (tickers.includes(ticker)) {
      setNotice(t.noticeAlready(ticker));
      return;
    }
    update([...tickers, ticker]);
    setDraft("");
    setNotice(
      getSeedStock(ticker)
        ? t.noticeSubscribed(ticker)
        : t.noticeSubscribedNoThesis(ticker),
    );
  }

  const stocks = tickers.map((x) =>
    localizeStock(getSeedStock(x) ?? placeholderStock(x), lang),
  );

  return (
    <>
      <h1 className="page-title">{t.homeTitle}</h1>
      <p className="page-subtitle">{t.homeSubtitle}</p>

      {stocks.length === 0 ? (
        <div className="card empty">
          <span className="empty-icon">
            <EmptyIcon />
          </span>
          {t.homeEmpty}
        </div>
      ) : (
        <div className="stock-list">
          {stocks.map((stock) => (
            <StockCard
              key={stock.ticker}
              stock={stock}
              onRemove={handleRemove}
            />
          ))}
        </div>
      )}

      <section className="card add-form">
        <h2>{t.addTitle}</h2>
        <p>{t.addDesc}</p>
        <form className="add-row" onSubmit={handleAdd}>
          <input
            className="input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t.addPlaceholder}
            aria-label={t.tickerLabel}
            autoCapitalize="characters"
            autoCorrect="off"
          />
          <button type="submit" className="btn btn-primary">
            {t.subscribe}
          </button>
        </form>
        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}
      </section>
    </>
  );
}
