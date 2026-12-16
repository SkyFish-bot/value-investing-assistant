/**
 * 深度研究接口的滥用防护（无登录保护时的兜底）。
 *
 * 内存计数，serverless 多实例下不精确，但能挡住脚本狂刷：
 * - 全站每日上限 RESEARCH_DAILY_CAP（默认 30，0 = 不限）
 * - 单 IP 每小时上限 RESEARCH_IP_HOURLY_CAP（默认 6，0 = 不限）
 * 真正的强保护仍是 APP_PASSWORD 登录或 Google AI Studio 的花费上限。
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

let dayWindow = { start: 0, count: 0 };
const ipWindows = new Map<string, { start: number; count: number }>();

function envCap(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** 返回 null 表示放行；返回字符串表示拒绝原因 */
export function checkResearchRateLimit(ip: string): string | null {
  const now = Date.now();
  const dailyCap = envCap("RESEARCH_DAILY_CAP", 30);
  const ipCap = envCap("RESEARCH_IP_HOURLY_CAP", 6);

  if (dailyCap > 0) {
    if (now - dayWindow.start >= DAY_MS) dayWindow = { start: now, count: 0 };
    if (dayWindow.count >= dailyCap) {
      return `今日深度研究已达上限（${dailyCap} 份），明天再试。`;
    }
  }
  if (ipCap > 0) {
    const w = ipWindows.get(ip);
    if (w && now - w.start < HOUR_MS && w.count >= ipCap) {
      return `请求太频繁，每小时最多 ${ipCap} 份深度研究，请稍后再试。`;
    }
  }

  // 放行才计数
  if (dailyCap > 0) dayWindow.count += 1;
  if (ipCap > 0) {
    const w = ipWindows.get(ip);
    if (!w || now - w.start >= HOUR_MS) {
      ipWindows.set(ip, { start: now, count: 1 });
    } else {
      w.count += 1;
    }
    if (ipWindows.size > 5000) ipWindows.clear();
  }
  return null;
}
