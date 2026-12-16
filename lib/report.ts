/**
 * 深度研究报告的数据结构（客户端与服务端共享，无服务端依赖）。
 *
 * 结构对应 DESIGN.md §2（2026-12-13 改版）：不要论文式长文，
 * 结论先行、表格优先、全文 3000–4500 字、5 分钟读完。
 * 每节先一句加粗判断（summary），再给少量证据（claims，可带表格）。
 */

export const REPORT_SECTIONS = [
  "核心结论",
  "生意与产品",
  "股价与估值",
  "基本面",
  "护城河",
  "竞争矩阵",
  "管理层与诚信",
  "风险与监控点",
] as const;

export type ReportSectionName = (typeof REPORT_SECTIONS)[number];

/** 兼容旧命名（种子数据/旧报告存档可能引用） */
export const THESIS_DIMENSIONS = REPORT_SECTIONS;
export type ThesisDimension = ReportSectionName;

export interface ReportClaim {
  text: string;
  /** 事实 / 推断 / 未知；轻量化：只标关键结论 */
  kind: "事实" | "推断" | "未知";
  sources: string[];
}

export interface ReportTable {
  headers: string[];
  rows: string[][];
}

export interface ReportSection {
  dimension: ReportSectionName;
  /** 该节一句加粗判断（结论先行） */
  summary: string;
  claims: ReportClaim[];
  /** 能用表格不用段落：财务趋势、竞争矩阵、估值对比等 */
  table?: ReportTable | null;
}

export interface FinancialFact {
  label: string;
  value: string;
  basis: string;
}

/** EDGAR 趋势序列：近 5 年年度 + 最近一季（代码取数） */
export interface FinancialTrend {
  label: string;
  points: { period: string; value: string }[];
}

export interface UsageRecord {
  step: string;
  model: string;
  promptTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
}

export interface ResearchReport {
  ticker: string;
  companyName: string;
  oneLiner: string;
  generatedAt: string;
  financials: FinancialFact[];
  financialsNote: string;
  /** 近 5 年 + 最近一季趋势（营收/净利润/经营现金流）；旧存档可能没有 */
  trend?: FinancialTrend[];
  sections: ReportSection[];
  sources: { title: string; url: string }[];
  usage: UsageRecord[];
  totalEstimatedCostUsd: number;
}

export type ResearchApiResponse =
  | { status: "ok"; report: ResearchReport; cached?: boolean }
  | { status: "not_configured"; message: string }
  | { status: "error"; message: string };
