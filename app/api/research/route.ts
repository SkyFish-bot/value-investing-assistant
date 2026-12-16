import { NextResponse } from "next/server";
import { isGeminiConfigured } from "@/lib/gemini";
import { checkResearchRateLimit } from "@/lib/rate-limit";
import { getLatestReportFromDb, saveReportToDb } from "@/lib/db";
import { runDeepResearch } from "@/lib/research";
import type { ResearchApiResponse } from "@/lib/report";

// 深度研究耗时分钟级，声明 Node runtime 并放宽超时
export const runtime = "nodejs";
export const maxDuration = 300;

const TICKER_RE = /^[A-Z][A-Z0-9.\-]{0,9}$/;

export async function POST(req: Request) {
  let ticker: string;
  let force = false;
  try {
    const body = (await req.json()) as { ticker?: unknown; force?: unknown };
    ticker = String(body.ticker ?? "").trim().toUpperCase();
    force = body.force === true;
  } catch {
    return NextResponse.json<ResearchApiResponse>(
      { status: "error", message: "请求格式不对，需要 JSON：{ ticker }" },
      { status: 400 },
    );
  }

  if (!TICKER_RE.test(ticker)) {
    return NextResponse.json<ResearchApiResponse>(
      { status: "error", message: "股票代码格式不对，请检查后重试。" },
      { status: 400 },
    );
  }

  // 已有存档报告且未要求强制更新：直接复用，不花 Gemini 额度
  if (!force) {
    try {
      const cached = await getLatestReportFromDb(ticker);
      if (cached) {
        return NextResponse.json<ResearchApiResponse>({
          status: "ok",
          report: cached,
          cached: true,
        });
      }
    } catch {
      // 报告库不可用时继续走生成流程，不阻断研究
    }
  }

  // 在线生成已关闭：只有管理员批量预生成（x-admin-key 与 ADMIN_KEY 一致）可生成新报告
  const adminKey = process.env.ADMIN_KEY;
  const isAdmin = Boolean(adminKey) && req.headers.get("x-admin-key") === adminKey;
  if (!isAdmin) {
    return NextResponse.json<ResearchApiResponse>(
      {
        status: "error",
        message: "该股票暂无存档报告。如需研究，请联系管理员申请。",
      },
      { status: 403 },
    );
  }

  if (!isGeminiConfigured()) {
    return NextResponse.json<ResearchApiResponse>({
      status: "not_configured",
      message:
        "尚未配置 GEMINI_API_KEY，深度研究未启用。配置方法见 README 的 M2 一节；未配置时不会生成任何报告数据。",
    });
  }

  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const limited = checkResearchRateLimit(ip);
  if (limited) {
    return NextResponse.json<ResearchApiResponse>(
      { status: "error", message: limited },
      { status: 429 },
    );
  }

  try {
    const report = await runDeepResearch(ticker);
    try {
      await saveReportToDb(report);
    } catch {
      // 存库失败不影响报告返回（前端仍有 localStorage 存档）
    }
    return NextResponse.json<ResearchApiResponse>({ status: "ok", report });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return NextResponse.json<ResearchApiResponse>(
      { status: "error", message: `深度研究失败：${detail}` },
      { status: 502 },
    );
  }
}
