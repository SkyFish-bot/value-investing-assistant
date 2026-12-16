/**
 * Neon Postgres 报告存储（服务端专用）。
 *
 * DATABASE_URL 未配置时全部返回空/跳过，应用退回 localStorage 行为，
 * 本地开发不受影响。Vercel Marketplace 集成 Neon 后会自动注入该变量。
 * 表结构首次访问时自建，无需手动迁移。
 */

import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import type { ResearchReport } from "@/lib/report";

let sqlClient: NeonQueryFunction<false, false> | null = null;
let schemaReady: Promise<void> | null = null;

export function isDbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

function getSql(): NeonQueryFunction<false, false> | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  if (!sqlClient) sqlClient = neon(url);
  return sqlClient;
}

async function ensureSchema(
  sql: NeonQueryFunction<false, false>,
): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS reports (
          id BIGSERIAL PRIMARY KEY,
          ticker TEXT NOT NULL,
          generated_at TIMESTAMPTZ NOT NULL,
          report JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          UNIQUE (ticker, generated_at)
        )`;
      await sql`
        CREATE INDEX IF NOT EXISTS reports_ticker_generated_idx
        ON reports (ticker, generated_at DESC)`;
    })().catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  return schemaReady;
}

/** 存一份报告（同 ticker 同 generatedAt 重复存自动忽略） */
export async function saveReportToDb(report: ResearchReport): Promise<boolean> {
  const sql = getSql();
  if (!sql) return false;
  await ensureSchema(sql);
  await sql`
    INSERT INTO reports (ticker, generated_at, report)
    VALUES (${report.ticker.toUpperCase()}, ${report.generatedAt}, ${JSON.stringify(report)}::jsonb)
    ON CONFLICT (ticker, generated_at) DO NOTHING`;
  return true;
}

/** 取某股票最新一份报告；无库/无记录返回 null */
export async function getLatestReportFromDb(
  ticker: string,
): Promise<ResearchReport | null> {
  const sql = getSql();
  if (!sql) return null;
  await ensureSchema(sql);
  const rows = await sql`
    SELECT report FROM reports
    WHERE ticker = ${ticker.toUpperCase()}
    ORDER BY generated_at DESC
    LIMIT 1`;
  return (rows[0]?.report as ResearchReport) ?? null;
}

/** 某股票的版本生成时间列表（新→旧），用于版本计数 */
export async function getReportVersionsFromDb(
  ticker: string,
): Promise<string[]> {
  const sql = getSql();
  if (!sql) return [];
  await ensureSchema(sql);
  const rows = await sql`
    SELECT generated_at FROM reports
    WHERE ticker = ${ticker.toUpperCase()}
    ORDER BY generated_at DESC
    LIMIT 50`;
  return rows.map((r) => new Date(r.generated_at as string).toISOString());
}

/**
 * 记录某期筛选命中名单，返回与上一期相比的新入选代码。
 * 同一期重复调用返回同一结果（diff 存表）。
 */
export async function recordScreenHits(
  asOf: string,
  tickers: string[],
): Promise<{ newEntrants: string[]; previousAsOf: string | null } | null> {
  const sql = getSql();
  if (!sql) return null;
  await ensureSchema(sql);
  await sql`
    CREATE TABLE IF NOT EXISTS screen_snapshots (
      as_of TEXT PRIMARY KEY,
      tickers JSONB NOT NULL,
      new_entrants JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  const existing = await sql`
    SELECT new_entrants FROM screen_snapshots WHERE as_of = ${asOf}`;
  if (existing[0]) {
    return {
      newEntrants: existing[0].new_entrants as string[],
      previousAsOf: null,
    };
  }
  const prev = await sql`
    SELECT as_of, tickers FROM screen_snapshots
    WHERE as_of < ${asOf}
    ORDER BY as_of DESC LIMIT 1`;
  const prevTickers = new Set<string>(
    prev[0] ? (prev[0].tickers as string[]) : [],
  );
  const newEntrants = prev[0]
    ? tickers.filter((t) => !prevTickers.has(t))
    : [];
  await sql`
    INSERT INTO screen_snapshots (as_of, tickers, new_entrants)
    VALUES (${asOf}, ${JSON.stringify(tickers)}::jsonb, ${JSON.stringify(newEntrants)}::jsonb)
    ON CONFLICT (as_of) DO NOTHING`;
  return {
    newEntrants,
    previousAsOf: prev[0] ? (prev[0].as_of as string) : null,
  };
}

/** 已存档报告列表（每只最新一份的元信息） */
export async function listStoredReports(): Promise<
  { ticker: string; companyName: string; oneLiner: string; generatedAt: string }[]
> {
  const sql = getSql();
  if (!sql) return [];
  await ensureSchema(sql);
  const rows = await sql`
    SELECT DISTINCT ON (ticker)
      ticker,
      report->>'companyName' AS company_name,
      report->>'oneLiner' AS one_liner,
      generated_at
    FROM reports
    ORDER BY ticker, generated_at DESC`;
  return rows.map((r) => ({
    ticker: r.ticker as string,
    companyName: (r.company_name as string) ?? "",
    oneLiner: (r.one_liner as string) ?? "",
    generatedAt: new Date(r.generated_at as string).toISOString(),
  }));
}

/** 糙版多用户订阅：匿名用户码 -> 订阅列表（无账号系统） */
export async function getUserSubscriptions(
  code: string,
): Promise<string[] | null> {
  const sql = getSql();
  if (!sql) return null;
  await ensureSchema(sql);
  await sql`
    CREATE TABLE IF NOT EXISTS user_subscriptions (
      user_code TEXT PRIMARY KEY,
      tickers JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  const rows = await sql`
    SELECT tickers FROM user_subscriptions WHERE user_code = ${code}`;
  return rows[0] ? (rows[0].tickers as string[]) : null;
}

export async function saveUserSubscriptions(
  code: string,
  tickers: string[],
): Promise<boolean> {
  const sql = getSql();
  if (!sql) return false;
  await ensureSchema(sql);
  await sql`
    CREATE TABLE IF NOT EXISTS user_subscriptions (
      user_code TEXT PRIMARY KEY,
      tickers JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await sql`
    INSERT INTO user_subscriptions (user_code, tickers, updated_at)
    VALUES (${code}, ${JSON.stringify(tickers)}::jsonb, now())
    ON CONFLICT (user_code)
    DO UPDATE SET tickers = EXCLUDED.tickers, updated_at = now()`;
  return true;
}
