import type { ResearchReport } from "./report";

/**
 * Muse 人工补写的存档报告（不用 Gemini，零生成成本）。
 * JSON 由 scripts/gen_static_reports_index.py 生成索引后导入；
 * 数据库里有更新版本时以数据库为准，这里只补缺。
 */
import index from "./reports-muse-index.json";

const reports = index as unknown as ResearchReport[];

export function getStaticReport(ticker: string): ResearchReport | null {
  return reports.find((r) => r.ticker === ticker) ?? null;
}

export function listStaticReports() {
  return reports.map((r) => ({
    ticker: r.ticker,
    companyName: r.companyName,
    oneLiner: r.oneLiner,
    generatedAt: r.generatedAt,
  }));
}
