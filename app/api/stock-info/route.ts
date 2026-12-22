import { NextResponse } from "next/server";
import { gardenStageDcf } from "@/lib/dcf";

export const runtime = "nodejs";

/**
 * GET /api/stock-info?ticker=PLX
 * 股票基础信息（参考 stockanalysis 详情页）：
 * - 行情：Nasdaq 官网公开接口（股价/涨跌/市值/52周区间/成交量/行业）
 * - 基本面比率：选股筛选快照（EDGAR TTM 计算，含 PE/EV-FCF/ROIC 等）
 * 任一来源失败时降级返回另一部分。
 */

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
  Accept: "application/json",
};

async function fetchJson(url: string, noCache = false): Promise<unknown> {
  const res = await fetch(url, {
    headers: HEADERS,
    signal: AbortSignal.timeout(10000),
    ...(noCache ? { cache: "no-store" as const } : { next: { revalidate: 900 } }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function num(value: unknown): number | null {
  if (typeof value === "number") return value;
  if (typeof value !== "string") return null;
  const n = Number(value.replace(/[$,%]/g, ""));
  return Number.isFinite(n) ? n : null;
}

export async function GET(req: Request) {
  const ticker = new URL(req.url).searchParams
    .get("ticker")
    ?.trim()
    .toUpperCase();
  if (!ticker || !/^[A-Z][A-Z0-9.\-]{0,9}$/.test(ticker)) {
    return NextResponse.json(
      { status: "error", message: "股票代码格式不对。" },
      { status: 400 },
    );
  }

  const origin = new URL(req.url).origin;
  const [infoR, summaryR, snapshotR] = await Promise.allSettled([
    fetchJson(
      `https://api.nasdaq.com/api/quote/${ticker}/info?assetclass=stocks`,
    ),
    fetchJson(
      `https://api.nasdaq.com/api/quote/${ticker}/summary?assetclass=stocks`,
    ),
    fetchJson(`${origin}/screen-snapshot.json`, true),
  ]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const info = infoR.status === "fulfilled" ? (infoR.value as any)?.data : null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const summary = summaryR.status === "fulfilled" ? (summaryR.value as any)?.data?.summaryData : null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const snapshot = snapshotR.status === "fulfilled" ? (snapshotR.value as any) : null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const row = snapshot?.rows?.find((r: any) => r.ticker === ticker) ?? null;

  const primary = info?.primaryData ?? {};
  const marketCap = num(summary?.MarketCap?.value) ?? row?.marketCap ?? null;

  return NextResponse.json({
    status: "ok",
    ticker,
    companyName: info?.companyName ?? row?.name ?? null,
    exchange: info?.exchange ?? summary?.Exchange?.value ?? row?.exchange ?? null,
    sector: summary?.Sector?.value ?? row?.sector ?? null,
    industry: summary?.Industry?.value ?? row?.industry ?? null,
    price: num(primary.lastSalePrice) ?? row?.price ?? null,
    changePct: num(primary.percentageChange),
    change: num(primary.netChange),
    volume: num(primary.volume) ?? num(summary?.ShareVolume?.value),
    week52: info?.keyStats?.fiftyTwoWeekHighLow?.value ?? null,
    marketCap,
    // 基本面比率来自筛选快照（EDGAR TTM）
    snapshotAsOf: snapshot?.asOf ?? null,
    pe: row?.pe ?? null,
    evToFcf: row?.evToFcf ?? null,
    evToFcfInclLeases: row?.evToFcfInclLeases ?? null,
    revenueTtm: row?.revenueTtm ?? null,
    revenueGrowth: row?.revenueGrowth ?? null,
    operatingMargin: row?.operatingMargin ?? null,
    fcfMargin: row?.fcfMargin ?? null,
    roic: row?.roic ?? null,
    debtToEquity: row?.debtToEquity ?? null,
    interestCoverage: row?.interestCoverage ?? null,
    dcf: row ? gardenStageDcf(row) : null,
  });
}
