import { NextResponse } from "next/server";
import { isDbConfigured, recordScreenHits } from "@/lib/db";

export const runtime = "nodejs";

/**
 * POST /api/screen-hits { asOf, tickers }
 * 记录本期筛选命中名单，返回相对上一期的新入选代码。
 */
export async function POST(req: Request) {
  let asOf = "";
  let tickers: string[] = [];
  try {
    const body = (await req.json()) as { asOf?: unknown; tickers?: unknown };
    asOf = String(body.asOf ?? "");
    tickers = Array.isArray(body.tickers)
      ? body.tickers.map((t) => String(t).toUpperCase()).slice(0, 500)
      : [];
  } catch {
    return NextResponse.json(
      { status: "error", message: "请求格式不对。" },
      { status: 400 },
    );
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf) || tickers.length === 0) {
    return NextResponse.json(
      { status: "error", message: "参数不对。" },
      { status: 400 },
    );
  }
  if (!isDbConfigured()) {
    return NextResponse.json({ status: "ok", dbConfigured: false, newEntrants: [] });
  }
  try {
    const result = await recordScreenHits(asOf, tickers);
    return NextResponse.json({
      status: "ok",
      dbConfigured: true,
      newEntrants: result?.newEntrants ?? [],
      previousAsOf: result?.previousAsOf ?? null,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { status: "error", message: `记录筛选名单失败：${detail}` },
      { status: 502 },
    );
  }
}
