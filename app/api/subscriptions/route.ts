import { NextResponse } from "next/server";
import {
  getUserSubscriptions,
  isDbConfigured,
  saveUserSubscriptions,
} from "@/lib/db";

export const runtime = "nodejs";

const CODE_RE = /^[A-Z0-9]{6,16}$/;

/** GET /api/subscriptions?code=XXXX 读取该用户码的订阅列表 */
export async function GET(req: Request) {
  const code = new URL(req.url).searchParams.get("code")?.trim().toUpperCase();
  if (!code || !CODE_RE.test(code)) {
    return NextResponse.json(
      { status: "error", message: "用户码格式不对。" },
      { status: 400 },
    );
  }
  if (!isDbConfigured()) {
    return NextResponse.json({ status: "ok", dbConfigured: false, tickers: null });
  }
  const tickers = await getUserSubscriptions(code);
  return NextResponse.json({ status: "ok", dbConfigured: true, tickers });
}

/** POST /api/subscriptions { code, tickers } 保存订阅列表 */
export async function POST(req: Request) {
  let code = "";
  let tickers: string[] = [];
  try {
    const body = (await req.json()) as { code?: unknown; tickers?: unknown };
    code = String(body.code ?? "").trim().toUpperCase();
    tickers = Array.isArray(body.tickers)
      ? body.tickers
          .map((t) => String(t).toUpperCase())
          .filter((t) => /^[A-Z][A-Z0-9.\-]{0,9}$/.test(t))
          .slice(0, 200)
      : [];
  } catch {
    return NextResponse.json(
      { status: "error", message: "请求格式不对。" },
      { status: 400 },
    );
  }
  if (!CODE_RE.test(code)) {
    return NextResponse.json(
      { status: "error", message: "用户码格式不对。" },
      { status: 400 },
    );
  }
  if (!isDbConfigured()) {
    return NextResponse.json({ status: "ok", dbConfigured: false });
  }
  await saveUserSubscriptions(code, tickers);
  return NextResponse.json({ status: "ok", dbConfigured: true });
}
