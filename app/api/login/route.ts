import { NextResponse } from "next/server";
import {
  AUTH_COOKIE,
  AUTH_MAX_AGE,
  expectedAuthToken,
  isAuthEnabled,
  verifyPassword,
} from "@/lib/auth";

export const runtime = "nodejs";

// 简单的登录限流：同一 IP 10 分钟内失败 10 次后拒绝（内存计数，
// serverless 多实例下不完美，但足够挡住在线爆破；强保护靠长密码）
const failures = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILURES = 10;

export async function POST(req: Request) {
  if (!isAuthEnabled()) {
    return NextResponse.json({ ok: true, authDisabled: true });
  }
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const record = failures.get(ip);
  if (record && record.resetAt > now && record.count >= MAX_FAILURES) {
    return NextResponse.json(
      { ok: false, message: "尝试次数过多，请 10 分钟后再试。" },
      { status: 429 },
    );
  }

  let password = "";
  try {
    const body = (await req.json()) as { password?: unknown };
    password = String(body.password ?? "");
  } catch {
    return NextResponse.json(
      { ok: false, message: "请求格式不对。" },
      { status: 400 },
    );
  }

  if (!(await verifyPassword(password))) {
    const next =
      record && record.resetAt > now
        ? { count: record.count + 1, resetAt: record.resetAt }
        : { count: 1, resetAt: now + WINDOW_MS };
    failures.set(ip, next);
    // 失败时稍作延迟，抬高爆破成本
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json(
      { ok: false, message: "密码不对。" },
      { status: 401 },
    );
  }

  failures.delete(ip);
  const token = await expectedAuthToken();
  const res = NextResponse.json({ ok: true });
  if (token) {
    res.cookies.set(AUTH_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: AUTH_MAX_AGE,
    });
  }
  return res;
}
