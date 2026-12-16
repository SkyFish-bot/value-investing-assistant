/**
 * SEC EDGAR 公开 API 取数（仅服务端）。
 *
 * 免费、无需 key。按 SEC 要求带合规 User-Agent（公司/应用名 + 联系邮箱，
 * 可用环境变量 SEC_USER_AGENT 覆盖为自己的邮箱）。
 *
 * 纪律（DESIGN.md §6）：财务数字由代码从 XBRL 结构化数据取，
 * 绝不让 LLM 生成；拉不到就明确标注未知，不编数字。
 */

import type { FinancialFact, FinancialTrend } from "./report";

const USER_AGENT =
  process.env.SEC_USER_AGENT ??
  "value-investing-assistant (personal research tool) contact@example.com";

async function edgarFetch(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    // EDGAR 数据更新不频繁，缓存 1 小时降低请求量
    next: { revalidate: 3600 },
  });
  if (!res.ok) throw new Error(`EDGAR 请求失败 ${res.status}: ${url}`);
  return res.json();
}

interface TickerEntry {
  cik_str: number;
  ticker: string;
  title: string;
}

let tickerCache: Map<string, TickerEntry> | null = null;

async function lookupTicker(ticker: string): Promise<TickerEntry | null> {
  if (!tickerCache) {
    const data = (await edgarFetch(
      "https://www.sec.gov/files/company_tickers.json",
    )) as Record<string, TickerEntry>;
    tickerCache = new Map(
      Object.values(data).map((e) => [e.ticker.toUpperCase(), e]),
    );
  }
  return tickerCache.get(ticker.toUpperCase()) ?? null;
}

function cikPadded(cik: number): string {
  return String(cik).padStart(10, "0");
}

interface XbrlUnit {
  start?: string;
  end: string;
  val: number;
  form: string;
  fp?: string;
  fy?: number;
  filed: string;
}

async function fetchConcept(
  cik: number,
  concept: string,
): Promise<XbrlUnit[] | null> {
  try {
    const data = (await edgarFetch(
      `https://data.sec.gov/api/xbrl/companyconcept/CIK${cikPadded(cik)}/us-gaap/${concept}.json`,
    )) as { units?: Record<string, XbrlUnit[]> };
    const units = data.units?.USD;
    if (!units?.length) return null;
    return units;
  } catch {
    return null;
  }
}

/** 取最近一个年报口径（10-K / FY）的值；没有则取最近一期 */
function latestAnnual(units: XbrlUnit[]): XbrlUnit | null {
  const annual = units
    .filter((u) => u.form === "10-K" && u.fp === "FY")
    .sort((a, b) => b.end.localeCompare(a.end));
  if (annual.length) return annual[0];
  const sorted = [...units].sort((a, b) => b.end.localeCompare(a.end));
  return sorted[0] ?? null;
}


function durationDays(u: XbrlUnit): number | null {
  if (!u.start) return null;
  return (Date.parse(u.end) - Date.parse(u.start)) / 86400000;
}

/** 近 5 年年度序列（10-K/FY、全年时长），同 end 取最新 filed */
function annualSeries(units: XbrlUnit[], years = 5): XbrlUnit[] {
  const byEnd = new Map<string, XbrlUnit>();
  for (const u of units) {
    const d = durationDays(u);
    if (u.form !== "10-K" || u.fp !== "FY") continue;
    if (d !== null && (d < 300 || d > 400)) continue;
    const prev = byEnd.get(u.end);
    if (!prev || u.filed > prev.filed) byEnd.set(u.end, u);
  }
  return [...byEnd.values()].sort((a,b)=>a.end.localeCompare(b.end)).slice(-years);
}

/**
 * 最近一季单季值。利润表科目 10-Q 直接报单季；现金流量表报年初至今累计，
 * 需用最新 YTD 减去上一期 YTD 推导单季，避免把 Q1 累计误标为最近一季。
 */
function latestQuarter(units: XbrlUnit[]): XbrlUnit | null {
  const tenQ = units.filter((u) => u.form === "10-Q" && durationDays(u) !== null);
  if (!tenQ.length) return null;
  const latestEnd = tenQ.map((u) => u.end).sort().at(-1)!;
  const atLatest = tenQ.filter((u) => u.end === latestEnd)
    .sort((a, b) => b.filed.localeCompare(a.filed));
  const single = atLatest.find((u) => {
    const d = durationDays(u)!;
    return d >= 60 && d <= 120;
  });
  if (single) return single;
  const ytd = atLatest[0];
  if (!ytd?.start) return null;
  const prior = tenQ
    .filter((u) => u.start === ytd.start && u.end < ytd.end)
    .sort((a, b) => b.end.localeCompare(a.end) || b.filed.localeCompare(a.filed))[0];
  if (!prior) return null;
  return { ...ytd, start: prior.end, val: ytd.val - prior.val };
}

function formatUsd(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : "";
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  return `${sign}$${abs.toLocaleString("en-US")}`;
}

const CONCEPTS: {
  label: string;
  concepts: { name: string; label?: string }[];
}[] = [
  {
    label: "营收",
    concepts: [
      { name: "RevenueFromContractWithCustomerExcludingAssessedTax" },
      { name: "Revenues" },
      { name: "SalesRevenueNet" },
    ],
  },
  {
    label: "净利润",
    concepts: [{ name: "NetIncomeLoss" }, { name: "ProfitLoss" }],
  },
  {
    label: "经营现金流",
    concepts: [
      { name: "NetCashProvidedByUsedInOperatingActivities" },
      {
        name: "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations",
      },
    ],
  },
  { label: "总资产", concepts: [{ name: "Assets" }] },
  { label: "总负债", concepts: [{ name: "Liabilities" }] },
  {
    label: "长期债务",
    concepts: [{ name: "LongTermDebtNoncurrent" }, { name: "LongTermDebt" }],
  },
  {
    label: "现金及等价物",
    concepts: [
      { name: "CashAndCashEquivalentsAtCarryingValue" },
      {
        name: "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents",
        label: "现金及等价物（含受限）",
      },
      { name: "Cash" },
    ],
  },
  {
    label: "股东权益",
    concepts: [
      { name: "StockholdersEquity" },
      {
        name: "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest",
        label: "股东权益（含少数股东）",
      },
    ],
  },
];

export interface EdgarResult {
  companyName: string | null;
  cik: number | null;
  financials: FinancialFact[];
  /** 营收/净利润/经营现金流：近 5 年年度 + 最近一季 */
  trend: FinancialTrend[];
  note: string;
}

export async function fetchEdgarFinancials(
  ticker: string,
): Promise<EdgarResult> {
  let entry: TickerEntry | null;
  try {
    entry = await lookupTicker(ticker);
  } catch {
    return {
      companyName: null,
      cik: null,
      financials: [], trend: [],
      note: "SEC EDGAR 暂时无法访问，财务数据未知（未编造）。",
    };
  }
  if (!entry) {
    return {
      companyName: null,
      cik: null,
      financials: [], trend: [],
      note: `SEC EDGAR 中未找到代码 ${ticker} 对应的申报主体，财务数据未知。`,
    };
  }

  const picked: { fact: FinancialFact; end: string }[] = [];
  const trend: FinancialTrend[] = [];
  const TREND_LABELS = new Set(["营收", "净利润", "经营现金流"]);
  for (const { label, concepts } of CONCEPTS) {
    // 公司会换 XBRL 标签（如 PAYS 现金科目 2021 年后停用旧标签）：
    // 所有候选标签都取，选最近一期 end 最新的那个，避免拿到多年前的旧值
    let best: { units: XbrlUnit[]; latest: XbrlUnit; label: string } | null =
      null;
    for (const concept of concepts) {
      const units = await fetchConcept(entry.cik_str, concept.name);
      if (!units) continue;
      const latest = latestAnnual(units);
      if (!latest) continue;
      if (!best || latest.end > best.latest.end) {
        best = { units, latest, label: concept.label ?? label };
      }
    }
    if (!best) continue;
    picked.push({
      fact: {
        label: best.label,
        value: formatUsd(best.latest.val),
        basis: `${best.latest.form}，截至 ${best.latest.end}`,
      },
      end: best.latest.end,
    });
    if (TREND_LABELS.has(label)) {
      const points = annualSeries(best.units).map((u) => ({
        period: `FY${u.end.slice(0, 4)}`,
        value: formatUsd(u.val),
      }));
      const q = latestQuarter(best.units);
      if (q)
        points.push({
          period: `最近一季（截至 ${q.end}）`,
          value: formatUsd(q.val),
        });
      if (points.length) trend.push({ label, points });
    }
  }
  // 兜底：某科目比最新科目旧 2 年以上，说明标签已停用，宁缺勿旧
  const newestEnd = picked.map((p) => p.end).sort().at(-1);
  const financials = picked
    .filter(
      (p) =>
        !newestEnd ||
        Date.parse(newestEnd) - Date.parse(p.end) <= 730 * 86400000,
    )
    .map((p) => p.fact);

  return {
    companyName: entry.title,
    cik: entry.cik_str,
    financials,
    trend,
    note: financials.length
      ? `财务数字来自 SEC EDGAR XBRL 结构化数据（CIK ${entry.cik_str}），最近年报口径并含近 5 年及最近一季趋势，由代码取数、非 LLM 生成。`
      : `已定位申报主体（CIK ${entry.cik_str}），但 XBRL 关键科目未取到，财务数据未知（未编造）。`,
  };
}
