import { NextResponse } from "next/server";
import {
  getLatestReportFromDb,
  getReportVersionsFromDb,
  isDbConfigured,
  listStoredReports,
} from "@/lib/db";

export const runtime = "nodejs";

/**
 * GET /api/reports?ticker=PACS
 * 返回数据库中该股票最新报告 + 版本时间列表。
 * 未配置数据库时 dbConfigured=false，前端退回 localStorage。
 */
export async function GET(req: Request) {
  const ticker = new URL(req.url).searchParams
    .get("ticker")
    ?.trim()
    .toUpperCase();
  // 无 ticker：返回已存档报告列表（报告库）
  if (!ticker) {
    if (!isDbConfigured()) {
      return NextResponse.json({ status: "ok", dbConfigured: false, reports: [] });
    }
    try {
      const reports = await listStoredReports();
      return NextResponse.json({ status: "ok", dbConfigured: true, reports });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      return NextResponse.json(
        { status: "error", message: `读取报告库失败：${detail}` },
        { status: 502 },
      );
    }
  }
  if (!ticker || !/^[A-Z][A-Z0-9.\-]{0,9}$/.test(ticker)) {
    return NextResponse.json(
      { status: "error", message: "股票代码格式不对。" },
      { status: 400 },
    );
  }
  if (!isDbConfigured()) {
    return NextResponse.json({
      status: "ok",
      dbConfigured: false,
      report: null,
      versions: [],
    });
  }
  try {
    const [report, versions] = await Promise.all([
      getLatestReportFromDb(ticker),
      getReportVersionsFromDb(ticker),
    ]);
    return NextResponse.json({
      status: "ok",
      dbConfigured: true,
      report,
      versions,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { status: "error", message: `读取报告库失败：${detail}` },
      { status: 502 },
    );
  }
}
