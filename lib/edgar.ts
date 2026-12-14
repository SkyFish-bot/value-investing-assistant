/**
 * SEC EDGAR 公开 API 取数（仅服务端）。
 *
 * 免费、无需 key。按 SEC 要求带合规 User-Agent（公司/应用名 + 联系邮箱，
 * 可用环境变量 SEC_USER_AGENT 覆盖为自己的邮箱）。
 *
 * 纪律（DESIGN.md §6）：财务数字由代码从 XBRL 结构化数据取，
 * 绝不让 LLM 生成；拉不到就明确标注未知，不编数字。
 */

import type { FinancialFact } from "./report";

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

function formatUsd(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : "";
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  return `${sign}$${abs.toLocaleString("en-US")}`;
}

const CONCEPTS: { label: string; concepts: string[] }[] = [
  {
    label: "营收",
    concepts: ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues"],
  },
  { label: "净利润", concepts: ["NetIncomeLoss"] },
  {
    label: "经营现金流",
    concepts: ["NetCashProvidedByUsedInOperatingActivities"],
  },
  { label: "总资产", concepts: ["Assets"] },
  { label: "总负债", concepts: ["Liabilities"] },
  { label: "长期债务", concepts: ["LongTermDebtNoncurrent"] },
  {
    label: "现金及等价物",
    concepts: ["CashAndCashEquivalentsAtCarryingValue"],
  },
  { label: "股东权益", concepts: ["StockholdersEquity"] },
];

export interface EdgarResult {
  companyName: string | null;
  cik: number | null;
  financials: FinancialFact[];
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
      financials: [],
      note: "SEC EDGAR 暂时无法访问，财务数据未知（未编造）。",
    };
  }
  if (!entry) {
    return {
      companyName: null,
      cik: null,
      financials: [],
      note: `SEC EDGAR 中未找到代码 ${ticker} 对应的申报主体，财务数据未知。`,
    };
  }

  const financials: FinancialFact[] = [];
  for (const { label, concepts } of CONCEPTS) {
    for (const concept of concepts) {
      const units = await fetchConcept(entry.cik_str, concept);
      if (!units) continue;
      const latest = latestAnnual(units);
      if (!latest) continue;
      financials.push({
        label,
        value: formatUsd(latest.val),
        basis: `${latest.form}，截至 ${latest.end}`,
      });
      break;
    }
  }

  return {
    companyName: entry.title,
    cik: entry.cik_str,
    financials,
    note: financials.length
      ? `财务数字来自 SEC EDGAR XBRL 结构化数据（CIK ${entry.cik_str}），最近年报口径，由代码取数、非 LLM 生成。`
      : `已定位申报主体（CIK ${entry.cik_str}），但 XBRL 关键科目未取到，财务数据未知（未编造）。`,
  };
}
