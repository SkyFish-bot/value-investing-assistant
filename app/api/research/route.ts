import { NextResponse } from "next/server";
import { isGeminiConfigured } from "@/lib/gemini";
import { checkResearchRateLimit } from "@/lib/rate-limit";
import { runDeepResearch } from "@/lib/research";
import type { ResearchApiResponse } from "@/lib/report";

// 深度研究耗时分钟级，声明 Node runtime 并放宽超时
export const runtime = "nodejs";
export const maxDuration = 300;

const TICKER_RE = /^[A-Z][A-Z0-9.\-]{0,9}$/;

export async function POST(req: Request) {
  let ticker: string;
  try {
    const body = (await req.json()) as { ticker?: unknown };
    ticker = String(body.ticker ?? "").trim().toUpperCase();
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
    return NextResponse.json<ResearchApiResponse>({ status: "ok", report });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return NextResponse.json<ResearchApiResponse>(
      { status: "error", message: `深度研究失败：${detail}` },
      { status: 502 },
    );
  }
}
