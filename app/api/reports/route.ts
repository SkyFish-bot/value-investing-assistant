import { NextResponse } from "next/server";
import {
  getLatestReportFromDb,
  getReportVersionsFromDb,
  isDbConfigured,
  listStoredReports,
} from "@/lib/db";
import { getStaticReport, listStaticReports } from "@/lib/static-reports";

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
      return NextResponse.json({ status: "ok", dbConfigured: false, reports: listStaticReports() });
    }
    try {
      const dbReports = await listStoredReports();
      const seen = new Set(dbReports.map((r: { ticker: string }) => r.ticker));
      const reports = [...dbReports, ...listStaticReports().filter((r) => !seen.has(r.ticker))].sort((a, b) => a.ticker.localeCompare(b.ticker));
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
    const staticReport = getStaticReport(ticker);
    return NextResponse.json({
      status: "ok",
      dbConfigured: false,
      report: staticReport,
      versions: staticReport ? [staticReport.generatedAt] : [],
    });
  }
  try {
    const [report, versions] = await Promise.all([
      getLatestReportFromDb(ticker),
      getReportVersionsFromDb(ticker),
    ]);
    const finalReport = report ?? getStaticReport(ticker);
    return NextResponse.json({
      status: "ok",
      dbConfigured: true,
      report: finalReport,
      versions: versions.length ? versions : finalReport ? [finalReport.generatedAt] : [],
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { status: "error", message: `读取报告库失败：${detail}` },
      { status: 502 },
    );
  }
}
