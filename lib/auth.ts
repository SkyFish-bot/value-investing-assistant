/**
 * 单用户密码保护（部署上线用）。
 *
 * 设置环境变量 APP_PASSWORD 后全站需要登录；未设置时不启用
 * （本地开发保持原样）。登录成功后发 httpOnly cookie，值为
 * HMAC-SHA256(APP_PASSWORD) 的十六进制，middleware 逐请求校验。
 * 以后给多人用时换 Google 登录白名单，接口保持不变。
 */

export const AUTH_COOKIE = "via-auth";
export const AUTH_MAX_AGE = 60 * 60 * 24 * 30; // 30 天

export function isAuthEnabled(): boolean {
  return Boolean(process.env.APP_PASSWORD);
}

async function hmacHex(message: string, key: string): Promise<string> {
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    enc.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** 期望的 cookie 值；未启用保护时返回 null */
export async function expectedAuthToken(): Promise<string | null> {
  const password = process.env.APP_PASSWORD;
  if (!password) return null;
  const secret = process.env.AUTH_SECRET || password;
  return hmacHex("via-auth-v1", secret);
}

/** 校验用户输入的密码（先哈希再比，避免长度/时序泄漏） */
export async function verifyPassword(input: string): Promise<boolean> {
  const password = process.env.APP_PASSWORD;
  if (!password) return false;
  const [a, b] = await Promise.all([
    hmacHex(input, "via-password-check"),
    hmacHex(password, "via-password-check"),
  ]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
