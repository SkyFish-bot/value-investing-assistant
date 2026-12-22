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
  revenueGrowth: number | null;
}

export interface DcfResult {
  valuePerShare: number;
  mosPrice: number; // 估值的 70%（30% 安全边际）
  priceToValue: number;
  belowValue: boolean;
  belowMos: boolean;
  growthY1to5: number;
  wacc: number;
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
  const wacc = 0.085;
  const gPerp = 0.02;
  const g1 =
    r.revenueGrowth === null
      ? 0.08
      : Math.min(0.08, Math.max(0, r.revenueGrowth / 2));
  const g2 = g1 / 2;
  // 优先用扣 SBC 后的 FCF（更保守）；原模型用 3 年平均平滑，快照只有 TTM
  const baseFcf = r.fcfAfterSbcTtm && r.fcfAfterSbcTtm > 0 ? Math.min(r.fcfTtm, r.fcfAfterSbcTtm) : r.fcfTtm;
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
