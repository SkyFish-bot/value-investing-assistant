"use client";

import Link from "next/link";
import { useState } from "react";
import { getSeedStock } from "@/lib/data";

export default function ExplorePage() {
  const [draft, setDraft] = useState("");
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const ticker = draft.trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(ticker)) {
      setError("代码格式不对，请检查后重试。");
      setSubmitted(null);
      return;
    }
    setError(null);
    setSubmitted(ticker);
  }

  const known = submitted ? getSeedStock(submitted) : undefined;

  return (
    <>
      <h1 className="page-title">探索新股</h1>
      <p className="page-subtitle">
        输入一只你感兴趣的股票，系统将深度搜索财报、竞争格局、管理层与行业一手信号，
        给出结构化定性分析——护城河、诚信、负债与现金流、红旗清单逐项交代，不给买卖建议。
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
          />
          <button type="submit" className="btn btn-primary">
            深度研究
          </button>
        </form>

        {error && (
          <p role="alert" style={{ marginTop: 12 }}>
            {error}
          </p>
        )}

        {submitted && (
          <div className="queued" role="status">
            <strong>
              {submitted} 的深度研究即将接入（M2）
            </strong>
            {known ? (
              <>
                这只股票已在首批订阅中，现有速写档案可以直接看：
                <Link
                  href={`/stocks/${known.ticker}`}
                  style={{ color: "var(--accent)", fontWeight: 650 }}
                >
                  {" "}
                  打开 {known.ticker} 论文档案 →
                </Link>
              </>
            ) : (
              <>
                M1 阶段还不会真的跑研究，也不会编造数据。M2 接入 SEC EDGAR
                与深度研究 pipeline 后，这里会生成带来源引用的结构化报告，
                满意可一键订阅，报告直接转为论文档案初稿。
              </>
            )}
          </div>
        )}

        <ol className="steps">
          <li>从 SEC EDGAR 取财报与结构化财务数据（数字不许 LLM 编）</li>
          <li>按论文框架分工研究：护城河、竞争、管理层与诚信、财务体质、红旗清单</li>
          <li>行业一手信号验证文化（如 healthcare 的 CMS 星级与检查缺陷）</li>
          <li>每条结论带来源，区分事实、推断与未知</li>
        </ol>
      </section>
    </>
  );
}
