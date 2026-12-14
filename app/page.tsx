"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getSeedStock, placeholderStock, type Stock } from "@/lib/data";
import {
  DEFAULT_SUBSCRIPTIONS,
  loadSubscriptions,
  saveSubscriptions,
} from "@/lib/subscriptions";

function StockCard({
  stock,
  onRemove,
}: {
  stock: Stock;
  onRemove: (ticker: string) => void;
}) {
  return (
    <article className="card stock-card">
      <div className="stock-head">
        <Link href={`/stocks/${stock.ticker}`} className="ticker">
          {stock.ticker}
        </Link>
        <span className="company">{stock.name}</span>
        <span className={`badge badge-${stock.health}`}>
          论文{stock.health}
        </span>
        <span className="spacer" />
        <button
          type="button"
          className="btn btn-ghost-danger"
          onClick={() => onRemove(stock.ticker)}
          aria-label={`取消订阅 ${stock.ticker}`}
        >
          取消订阅
        </button>
      </div>

      <Link href={`/stocks/${stock.ticker}`}>
        <p className="one-liner">{stock.oneLiner}</p>
        <p className="health-reason">{stock.healthReason}</p>

        {stock.latestChange ? (
          <div className="change">
            <div className="change-meta">
              最近重要变化 · {stock.latestChange.date} · 影响「
              {stock.latestChange.dimension}」
            </div>
            {stock.latestChange.text}
          </div>
        ) : (
          <div className="change change-calm">
            近期无重要变化，论文平静。没有值得打扰你的事。
          </div>
        )}
      </Link>
    </article>
  );
}

export default function HomePage() {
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
    update(tickers.filter((t) => t !== ticker));
    setNotice(`已取消订阅 ${ticker}。`);
  }

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const ticker = draft.trim().toUpperCase();
    if (!ticker) return;
    if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(ticker)) {
      setNotice("代码格式不对，请检查后重试。");
      return;
    }
    if (tickers.includes(ticker)) {
      setNotice(`${ticker} 已经在订阅列表里了。`);
      return;
    }
    update([...tickers, ticker]);
    setDraft("");
    setNotice(
      getSeedStock(ticker)
        ? `已订阅 ${ticker}。`
        : `已订阅 ${ticker}。它还没有论文档案，深度研究将在 M2 接入后生成。`,
    );
  }

  const stocks = tickers.map((t) => getSeedStock(t) ?? placeholderStock(t));

  return (
    <>
      <h1 className="page-title">我的订阅</h1>
      <p className="page-subtitle">
        只盯你选的少数股票。只有基本面变化动摇或强化投资论文时才提醒，没变化就沉默。
      </p>

      {stocks.length === 0 ? (
        <div className="card empty">
          还没有订阅。在下方添加股票代码，或去「探索新股」看看。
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
        <h2>添加订阅</h2>
        <p>
          输入股票代码即可。M1 阶段订阅保存在本机浏览器；深度研究（M2）接入后，新股票会自动生成论文档案。
        </p>
        <form className="add-row" onSubmit={handleAdd}>
          <input
            className="input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="如 BRK.B"
            aria-label="股票代码"
            autoCapitalize="characters"
            autoCorrect="off"
          />
          <button type="submit" className="btn btn-primary">
            订阅
          </button>
        </form>
        {notice && (
          <p role="status" style={{ marginTop: 12 }}>
            {notice}
          </p>
        )}
      </section>
    </>
  );
}
