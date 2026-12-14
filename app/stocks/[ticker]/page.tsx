"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { getSeedStock, placeholderStock } from "@/lib/data";
import type { ResearchReport } from "@/lib/report";
import { loadReport } from "@/lib/subscriptions";

export default function StockDetailPage({
  params,
}: {
  params: Promise<{ ticker: string }>;
}) {
  const { ticker } = use(params);
  const [report, setReport] = useState<ResearchReport | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setReport(loadReport(ticker));
    setLoaded(true);
  }, [ticker]);

  // 已生成深度研究报告时，论文档案以报告为准，覆盖种子占位
  if (loaded && report) {
    return (
      <>
        <Link href="/" className="back-link">
          ← 返回我的订阅
        </Link>
        <section className="card detail-head">
          <div className="stock-head">
            <span className="ticker">{report.ticker}</span>
            <span className="company">{report.companyName}</span>
            <span className="badge badge-中性">深度研究报告</span>
          </div>
          <p className="one-liner">{report.oneLiner}</p>
          <p className="health-reason">
            生成于 {new Date(report.generatedAt).toLocaleString("zh-CN")} ·
            本次估算成本 ${report.totalEstimatedCostUsd.toFixed(3)}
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
        <div className="thesis-grid">
          {report.sections.map((section) => (
            <section className="card thesis-section" key={section.dimension}>
              <h2>{section.dimension}</h2>
              <p><strong>{section.summary}</strong></p>
            {section.table && (
              <div className="table-wrap"><table className="report-table">
                <thead><tr>{section.table.headers.map((h) => <th key={h}>{h}</th>)}</tr></thead>
                <tbody>{section.table.rows.map((row, i) => (<tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>))}</tbody>
              </table></div>
            )}
              <ul className="claim-list">
                {section.claims.map((claim, i) => (
                  <li key={i}>
                    <span className={`kind-tag kind-${claim.kind}`}>
                      {claim.kind}
                    </span>
                    {claim.text}
                    {claim.sources.map((url) => (
                      <a
                        key={url}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="source-link"
                      >
                        来源
                      </a>
                    ))}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <p className="source-note">
          {report.financialsNote}
          报告由 Gemini 联网研究生成，结论带来源并区分事实/推断/未知；信息工具，非投资建议。
        </p>
      </>
    );
  }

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
          ? "档案内容来自 2026-12-13 初步核查（DESIGN.md §11 速写）；在「探索新股」对这只股票跑一次深度研究并订阅后，这里会换成带来源引用的正式报告。"
          : "这只股票还没有论文档案。去「探索新股」跑一次深度研究并订阅，这里就会生成带来源引用的结构化定性分析。"}
      </p>
    </>
  );
}
