import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, expectedAuthToken, isAuthEnabled } from "@/lib/auth";

/**
 * 全站登录保护：APP_PASSWORD 未设置时直接放行（本地开发）；
 * 设置后除登录页/登录接口/静态资源外都要求有效 cookie。
 * 页面请求未登录跳 /login，API 请求返回 401。
 */
export async function middleware(req: NextRequest) {
  if (!isAuthEnabled()) return NextResponse.next();

  const { pathname } = req.nextUrl;
  if (pathname === "/login" || pathname === "/api/login") {
    return NextResponse.next();
  }

  const expected = await expectedAuthToken();
  const token = req.cookies.get(AUTH_COOKIE)?.value;
  if (expected && token === expected) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { status: "error", message: "未登录，请先登录。" },
      { status: 401 },
    );
  }
  const loginUrl = new URL("/login", req.url);
  loginUrl.searchParams.set("next", pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
