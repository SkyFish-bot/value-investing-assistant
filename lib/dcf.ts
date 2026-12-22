/**
 * Garden Stage DCF（Haofeng 工作流里的现金流折现估值技巧）：
 * - 折现率 WACC 8.5%，永续增长 2%，安全边际 30%
 * - 前 5 年 FCF 增速 g，后 5 年 g/2；g 由营收增速推导并钳制在 0–12%
 *   （原模型 g 为人工假设默认 8%；快照无 3 年平均 FCF，起跳基数用 TTM FCF）
 * - 企业价值 = 10 年 FCF 现值 + 永续终值现值；股权价值 = 企业价值 − 净债务
 *   （净债务 = 快照 EV − 市值，不含租赁，与筛选口径一致）
 */
export interface DcfInput {
  price: number;
  marketCap: number;
  enterpriseValue: number | null;
  fcfTtm: number;
  fcfAfterSbcTtm?: number | null;
  fcfAvg3y?: number | null;
  revenueGrowth: number | null;
  debtToEquity?: number | null;
  interestCoverage?: number | null;
  industry?: string;
  history?: { year: number; revenue: number | null }[];
  sector?: string;
}

const CYCLICAL = /oil|gas|energy|coal|mining|steel|aluminum|copper|gold|silver|shipping|marine|chemical|semiconductor equipment|auto|airline|hotel|casino|homebuild|construction material/i;

export interface DcfResult {
  valuePerShare: number;
  mosPrice: number; // 估值的 70%（30% 安全边际）
  priceToValue: number;
  belowValue: boolean;
  belowMos: boolean;
  growthY1to5: number;
  wacc: number;
  gPerp: number;
  baseFcf: number;
  netDebt: number;
  shares: number;
  pvFcf10y: number;
  pvTerminal: number;
  enterpriseValueDcf: number;
  equityValue: number;
  projection: { year: number; fcf: number; discountFactor: number; pv: number }[];
}

export function gardenStageDcf(r: DcfInput): DcfResult | null {
  if (!r.price || !r.marketCap || r.fcfTtm <= 0) return null;
  // 3 年平均 FCF 为负：估值不适用，不回退 TTM（Haofeng 2026-12-22 定）。
  if (r.fcfAvg3y != null && r.fcfAvg3y <= 0) return null;
  // WACC 按个股风险自动调整（基础 8.5%，Haofeng 样板值）：
  // 小市值流动性、杠杆、利息覆盖、周期行业逐项加风险溢价，上限 13%。
  let wacc = 0.085;
  if (r.marketCap < 3e8) wacc += 0.015;
  else if (r.marketCap < 1e9) wacc += 0.01;
  else if (r.marketCap < 3e9) wacc += 0.005;
  if (r.debtToEquity != null && r.debtToEquity > 1) wacc += 0.01;
  else if (r.debtToEquity != null && r.debtToEquity > 0.5) wacc += 0.005;
  if (r.interestCoverage != null && r.interestCoverage < 5) wacc += 0.01;
  else if (r.interestCoverage != null && r.interestCoverage < 10) wacc += 0.005;
  const cyclical = CYCLICAL.test(`${r.industry ?? ""} ${r.sector ?? ""}`);
  if (cyclical) wacc += 0.01;
  wacc = Math.min(0.13, wacc);
  const gPerp = cyclical ? 0.01 : 0.02;
  // g：营收增速/2，钳制 0–10%；周期股 FCF 增速上限压到 3%（峰值不可外推）。
  // g 依据：TTM 营收增速与近 3 年营收 CAGR 取平均再减半（单年 TTM 太噪，
  // 如 TTD TTM 增速 7% 但 3 年 CAGR 22%），钳制 0–10%。
  const revs = (r.history ?? []).filter((h) => h.revenue && h.revenue > 0);
  let cagr: number | null = null;
  if (revs.length >= 3) {
    const a = revs[revs.length - 3], b = revs[revs.length - 1];
    const yrs = b.year - a.year;
    if (yrs > 0) cagr = Math.pow(b.revenue! / a.revenue!, 1 / yrs) - 1;
  }
  const growthSignal =
    r.revenueGrowth !== null && cagr !== null ? (r.revenueGrowth + cagr) / 2
    : r.revenueGrowth ?? cagr;
  let g1 = growthSignal === null ? 0.05 : Math.min(0.1, Math.max(0, growthSignal / 2));
  if (cyclical) g1 = Math.min(g1, 0.03);
  const g2 = g1 / 2;
  // 优先用扣 SBC 后的 FCF（更保守）；原模型用 3 年平均平滑，快照只有 TTM
  // 基数用过去 3 年平均 FCF 平滑（Haofeng 模版口径，TTM 一年无代表性）；
  // 无历史数据时回退 TTM 扣 SBC。周期股再打八折模拟中周期水平。
  const baseFcfRaw = r.fcfAvg3y && r.fcfAvg3y > 0 ? r.fcfAvg3y
    : r.fcfAfterSbcTtm && r.fcfAfterSbcTtm > 0 ? Math.min(r.fcfTtm, r.fcfAfterSbcTtm) : r.fcfTtm;
  const baseFcf = cyclical ? baseFcfRaw * 0.8 : baseFcfRaw;
  let fcf = baseFcf;
  let pv = 0;
  const projection: DcfResult["projection"] = [];
  for (let year = 1; year <= 10; year++) {
    fcf *= 1 + (year <= 5 ? g1 : g2);
    const discountFactor = 1 / Math.pow(1 + wacc, year);
    pv += fcf * discountFactor;
    projection.push({ year, fcf, discountFactor, pv: fcf * discountFactor });
  }
  const pvFcf10y = pv;
  const terminal = (fcf * (1 + gPerp)) / (wacc - gPerp);
  const pvTerminal = terminal / Math.pow(1 + wacc, 10);
  pv += pvTerminal;
  const netDebt = (r.enterpriseValue ?? r.marketCap) - r.marketCap;
  const equityValue = pv - netDebt;
  const shares = r.marketCap / r.price;
  const valuePerShare = equityValue / shares;
  if (!Number.isFinite(valuePerShare) || valuePerShare <= 0) return null;
  return {
    valuePerShare,
    mosPrice: valuePerShare * 0.7,
    priceToValue: r.price / valuePerShare,
    belowValue: r.price < valuePerShare,
    belowMos: r.price < valuePerShare * 0.7,
    growthY1to5: g1,
    wacc,
    gPerp,
    baseFcf,
    netDebt,
    shares,
    pvFcf10y,
    pvTerminal,
    enterpriseValueDcf: pv,
    equityValue,
    projection,
  };
}
