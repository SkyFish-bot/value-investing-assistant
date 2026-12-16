/**
 * 分诊评分：按「数据干净程度」给筛选命中排序。
 *
 * 产品定位：只找小众、潜力、优质、小市值、远离大盘和新闻热点的股票。
 * 评分不判断好坏，只扣掉指标失真信号，帮用户先读数据可信的：
 * 一次性收入撑的增速/现金流、回购掏空的 ROIC、周期行业、
 * 微型股市值过小（流动性）、杠杆贴线、含租赁估值超阈值等。
 */

export interface TriageInput {
  marketCap: number;
  sector: string;
  industry: string;
  evToFcf: number | null;
  evToFcfInclLeases: number | null;
  pe: number | null;
  revenueGrowth: number | null;
  operatingMargin: number;
  fcfMargin: number;
  interestCoverage: number | null;
  debtToEquity: number | null;
  roic: number | null;
}

export interface TriageResult {
  score: number; // 0–100，越高数据越干净
  grade: "A" | "B" | "C" | "D";
  flags: string[];
}

const CYCLICAL = /oil|gas|energy|mining|precious metals|aluminum|marine transportation|coal|steel/i;

export function triageScore(r: TriageInput, lang: "zh" | "en"): TriageResult {
  let score = 100;
  const flags: string[] = [];
  const add = (points: number, zh: string, en: string) => {
    score -= points;
    flags.push(lang === "en" ? en : zh);
  };

  // 市值定位：小市值加分方向，微型股流动性扣分，大盘偏离定位扣分
  if (r.marketCap < 50e6) add(25, "微型股，流动性风险", "micro-cap liquidity");
  else if (r.marketCap < 150e6) add(10, "市值很小", "very small cap");
  if (r.marketCap > 20e9) add(20, "大盘股，偏离定位", "large cap, off-focus");
  else if (r.marketCap > 10e9) add(10, "市值偏大", "mid/large cap");

  // 一次性/失真信号
  if (r.revenueGrowth !== null && r.revenueGrowth > 1)
    add(25, "营收增速>100%，疑一次性收入", "growth >100%, likely one-off");
  else if (r.revenueGrowth !== null && r.revenueGrowth > 0.6)
    add(12, "营收增速异常高", "unusually high growth");
  if (r.fcfMargin > 0.6)
    add(25, "FCF率>60%，现金流口径存疑", "FCF margin >60%");
  else if (r.fcfMargin > r.operatingMargin + 0.3)
    add(12, "FCF率远高于利润率", "FCF margin >> op margin");
  if (r.roic !== null && r.roic > 1)
    add(20, "ROIC>100%，投入资本失真", "ROIC >100%, distorted");
  else if (r.roic !== null && r.roic > 0.6)
    add(8, "ROIC异常高", "very high ROIC");
  if (r.evToFcf !== null && r.evToFcf < 2)
    add(15, "EV/FCF<2，便宜得反常", "EV/FCF <2, suspiciously cheap");
  if (r.pe !== null && r.pe > 40 && r.evToFcf !== null && r.evToFcf < 10)
    add(12, "PE与EV/FCF口径打架", "PE vs EV/FCF mismatch");
  if (r.operatingMargin > 0.55)
    add(10, "利润率异常高，核一次性收入", "margin unusually high");

  // 周期与杠杆
  if (CYCLICAL.test(`${r.sector} ${r.industry}`))
    add(15, "周期行业", "cyclical industry");
  if (r.interestCoverage !== null && r.interestCoverage < 6)
    add(8, "利息覆盖贴线", "thin interest coverage");
  if (r.debtToEquity !== null && r.debtToEquity > 0.5)
    add(8, "杠杆偏高", "higher leverage");
  if (r.evToFcfInclLeases !== null && r.evToFcfInclLeases >= 20)
    add(10, "含租赁EV/FCF超阈值", "lease-incl. EV/FCF ≥20");
  if (r.operatingMargin < 0.12)
    add(5, "利润率贴线过关", "margin barely passes");

  score = Math.max(0, Math.min(100, score));
  const grade = score >= 85 ? "A" : score >= 70 ? "B" : score >= 50 ? "C" : "D";
  return { score, grade, flags };
}

/** 阅读分级：A 先读 / B 便宜核可持续 / C 失真或周期 / D 微型股流动性先行 */
export function triageTier(
  r: TriageInput,
  lang: "zh" | "en",
): { tier: "A" | "B" | "C" | "D"; score: number; flags: string[] } {
  const { score, grade, flags } = triageScore(r, lang);
  const tier = r.marketCap < 50e6 ? "D" : grade;
  return { tier, score, flags };
}
