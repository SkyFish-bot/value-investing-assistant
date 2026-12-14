import Link from "next/link";
import { getSeedStock, placeholderStock, SEED_STOCKS } from "@/lib/data";

export function generateStaticParams() {
  return SEED_STOCKS.map((s) => ({ ticker: s.ticker }));
}

export default async function StockDetailPage({
  params,
}: {
  params: Promise<{ ticker: string }>;
}) {
  const { ticker } = await params;
  const stock = getSeedStock(ticker) ?? placeholderStock(ticker);
  const isSeed = Boolean(getSeedStock(ticker));

  return (
    <>
      <Link href="/" className="back-link">
        ← 返回我的订阅
      </Link>

      <section className="card detail-head">
        <div className="stock-head">
          <span className="ticker">{stock.ticker}</span>
          <span className="company">{stock.name}</span>
          <span className={`badge badge-${stock.health}`}>
            论文{stock.health}
          </span>
        </div>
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
            近期无重要变化，论文平静。
          </div>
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
              {section.title}
              {section.pending && <span className="pending-tag">待深度研究</span>}
            </h2>
            <p className={section.pending && section.body === "待深度研究" ? "pending-body" : undefined}>
              {section.body}
            </p>
          </section>
        ))}
      </div>

      <p className="source-note">
        {isSeed
          ? "档案内容来自 2026-12-13 初步核查（DESIGN.md §11 速写），正式论文档案待 M2 深度研究 pipeline 生成；所有数字均带口径，未核查项标注「待深度研究」。"
          : "这只股票还没有论文档案。M2 深度研究接入后，这里会生成带来源引用的结构化定性分析。"}
      </p>
    </>
  );
}
