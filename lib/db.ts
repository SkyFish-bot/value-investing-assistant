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
