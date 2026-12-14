"use client";

/**
 * 深度研究报告的八节渲染（探索页与详情页共用）。
 * 报告正文不翻译（语言随生成）；节标题、事实/推断/未知标签、来源链接随 UI 语言。
 */

import { sectionTitle, useI18n } from "@/lib/i18n";
import type { ResearchReport } from "@/lib/report";

export function kindLabel(kind: string, t: ReturnType<typeof useI18n>["t"]) {
  return kind === "事实"
    ? t.kindFact
    : kind === "推断"
      ? t.kindInference
      : t.kindUnknown;
}

export default function ReportSections({ report }: { report: ResearchReport }) {
  const { lang, t } = useI18n();
  return (
    <div className="thesis-grid">
      {report.sections.map((section) => (
        <section className="card thesis-section" key={section.dimension}>
          <h2>{sectionTitle(section.dimension, lang)}</h2>
          <p>
            <strong>{section.summary}</strong>
          </p>
          {section.table && (
            <div className="table-wrap">
              <table className="report-table">
                <thead>
                  <tr>
                    {section.table.headers.map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {section.table.rows.map((row, i) => (
                    <tr key={i}>
                      {row.map((cell, j) => (
                        <td key={j}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <ul className="claim-list">
            {section.claims.map((claim, i) => (
              <li key={i}>
                <span className={`kind-tag kind-${claim.kind}`}>
                  {kindLabel(claim.kind, t)}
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
                    {t.source}
                  </a>
                ))}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
