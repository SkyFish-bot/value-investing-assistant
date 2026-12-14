/**
 * 深度研究报告的数据结构（客户端与服务端共享，无服务端依赖）。
 * 结构对应 DESIGN.md §2 的八个维度。
 */

export const THESIS_DIMENSIONS = [
  "生意本质",
  "护城河",
  "竞争格局",
  "管理层与诚信",
  "财务体质",
  "文化与客户价值",
  "风险红旗",
  "论文失效条件",
] as const;

export type ThesisDimension = (typeof THESIS_DIMENSIONS)[number];

export interface ReportClaim {
  /** 结论正文 */
  text: string;
  /** 事实 / 推断 / 未知（DESIGN.md §6 防幻觉纪律） */
  kind: "事实" | "推断" | "未知";
  /** 来源 URL 列表；无来源的推断可为空，但报告会标注 */
  sources: string[];
}

export interface ReportSection {
  dimension: ThesisDimension;
  /** 该维度的一段话综合判断 */
  summary: string;
  claims: ReportClaim[];
}

export interface FinancialFact {
  label: string;
  value: string;
  /** 口径，如「FY2025 10-K，截至 2025-12-31」 */
  basis: string;
}

export interface UsageRecord {
  step: string;
  model: string;
  promptTokens: number;
  outputTokens: number;
  /** 估算成本（美元） */
  estimatedCostUsd: number;
}

export interface ResearchReport {
  ticker: string;
  companyName: string;
  /** 一句话生意描述 */
  oneLiner: string;
  generatedAt: string;
  /** EDGAR 结构化财务数据（代码取数，非 LLM 生成）；拉不到时为空数组 */
  financials: FinancialFact[];
  /** EDGAR 数据说明：来源或未拉到的原因 */
  financialsNote: string;
  sections: ReportSection[];
  /** 全部来源（去重） */
  sources: { title: string; url: string }[];
  usage: UsageRecord[];
  totalEstimatedCostUsd: number;
}

export type ResearchApiResponse =
  | { status: "ok"; report: ResearchReport }
  | { status: "not_configured"; message: string }
  | { status: "error"; message: string };
