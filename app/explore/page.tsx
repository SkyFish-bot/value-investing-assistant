"use client";

import Link from "next/link";
import { useState } from "react";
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
  | { kind: "done"; report: ResearchReport; subscribed: boolean };

export default function ExplorePage() {
  const [draft, setDraft] = useState("");
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const ticker = draft.trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(ticker)) {
      setPhase({ kind: "error", message: "代码格式不对，请检查后重试。" });
      return;
    }
    setPhase({ kind: "loading", ticker });
    try {
      const res = await fetch("/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticker }),
      });
      const data = (await res.json()) as ResearchApiResponse;
      if (data.status === "ok") {
        setPhase({
          kind: "done",
          report: data.report,
          subscribed: loadSubscriptions().includes(data.report.ticker),
        });
      } else if (data.status === "not_configured") {
        setPhase({ kind: "not_configured", message: data.message });
      } else {
        setPhase({ kind: "error", message: data.message });
      }
    } catch {
      setPhase({
        kind: "error",
        message: "请求失败，网络或服务异常，请稍后重试。",
      });
    }
  }

  function handleSubscribe(report: ResearchReport) {
    const subs = loadSubscriptions();
    if (!subs.includes(report.ticker)) {
      saveSubscriptions([...subs, report.ticker]);
    }
    saveReport(report);
    setPhase({ kind: "done", report, subscribed: true });
  }

  return (
    <>
      <h1 className="page-title">探索新股</h1>
      <p className="page-subtitle">
        输入一只你感兴趣的股票，系统先从 SEC EDGAR 取结构化财务数据，再用
        Gemini 联网深度研究，给出简洁深度报告（结论先行、表格优先，5 分钟读完）——含竞争矩阵与估值对比，
        关键结论带来源，不给买卖建议。满意可一键订阅，报告直接转为论文档案。
      </p>

      <section className="card explore-card">
        <form className="add-row" onSubmit={handleSubmit}>
          <input
            className="input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="输入股票代码，如 PACS"
            aria-label="股票代码"
            autoCapitalize="characters"
            autoCorrect="off"
            disabled={phase.kind === "loading"}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={phase.kind === "loading"}
          >
            {phase.kind === "loading" ? "研究中…" : "深度研究"}
          </button>
        </form>

        {phase.kind === "loading" && (
          <div className="queued" role="status">
            <strong>正在深度研究 {phase.ticker}</strong>
            <br />
            正在取 EDGAR 财报数据并联网检索，通常需要 1–3 分钟，请勿关闭页面。
          </div>
        )}

        {phase.kind === "not_configured" && (
          <div className="queued" role="status">
            <strong>深度研究尚未启用</strong>
            <br />
            {phase.message}
          </div>
        )}

        {phase.kind === "error" && (
          <p role="alert" style={{ marginTop: 12 }}>
            {phase.message}
          </p>
        )}

        <ol className="steps">
          <li>从 SEC EDGAR 取财报与结构化财务数据（数字不许 LLM 编）</li>
          <li>Gemini 联网检索：股价与估值、市场规模与竞争矩阵、护城河、管理层与诚信</li>
          <li>结构化提取为八节简洁报告：核心结论先行，能用表格不用段落</li>
        </ol>
      </section>

      {phase.kind === "done" && (
        <ReportView
          report={phase.report}
          subscribed={phase.subscribed}
          onSubscribe={() => handleSubscribe(phase.report)}
        />
      )}
    </>
  );
}

function ReportView({
  report,
  subscribed,
  onSubscribe,
}: {
  report: ResearchReport;
  subscribed: boolean;
  onSubscribe: () => void;
}) {
  return (
    <>
      <section className="card detail-head" style={{ marginTop: 16 }}>
        <div className="stock-head">
          <span className="ticker">{report.ticker}</span>
          <span className="company">{report.companyName}</span>
          <span className="spacer" />
          {subscribed ? (
            <Link href={`/stocks/${report.ticker}`} className="btn btn-primary">
              已订阅，打开论文档案 →
            </Link>
          ) : (
            <button type="button" className="btn btn-primary" onClick={onSubscribe}>
              一键订阅
            </button>
          )}
        </div>
        <p className="one-liner">{report.oneLiner}</p>
        <p className="health-reason">
          生成于 {new Date(report.generatedAt).toLocaleString("zh-CN")} ·
          本次估算成本 ${report.totalEstimatedCostUsd.toFixed(3)}（
          {report.usage
            .map(
              (u) =>
                `${u.step} ${u.model} 输入 ${u.promptTokens.toLocaleString()} / 输出 ${u.outputTokens.toLocaleString()} token，$${u.estimatedCostUsd.toFixed(3)}`,
            )
            .join("；")}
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
        <p className="source-note">{report.financialsNote}</p>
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

      {report.sources.length > 0 && (
        <section className="card" style={{ marginTop: 16 }}>
          <h2 style={{ marginTop: 0 }}>全部来源</h2>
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
