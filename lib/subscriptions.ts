/**
 * 订阅管理（M1 占位实现）。
 *
 * M1 用 localStorage 持久化订阅的代码列表，仅为打通 UI 流程。
 * M2 起换成 Neon Postgres（见 DESIGN.md §7 的 subscriptions 表），
 * 本模块的函数签名保持不变，内部实现替换为 API 调用。
 */

const STORAGE_KEY = "via:subscriptions:v1";

/** 首批默认订阅（DESIGN.md §11 已定决策） */
export const DEFAULT_SUBSCRIPTIONS: string[] = [];

export function loadSubscriptions(): string[] {
  if (typeof window === "undefined") return DEFAULT_SUBSCRIPTIONS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SUBSCRIPTIONS;
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.every((x) => typeof x === "string")) {
      return parsed;
    }
    return DEFAULT_SUBSCRIPTIONS;
  } catch {
    return DEFAULT_SUBSCRIPTIONS;
  }
}

export function saveSubscriptions(tickers: string[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tickers));
  } catch {
    // localStorage 不可用（隐私模式等）时静默降级为仅内存状态
  }
}

/**
 * 深度研究报告存档（M2）：一键订阅时把报告一并存 localStorage，
 * 详情页优先读生成的论文档案，覆盖种子占位。
 * 后续换 Neon Postgres 的 research_reports / theses 表（DESIGN.md §7）。
 *
 * 版本历史（2026-12-14）：更新报告不覆盖旧版，按生成时间倒序存
 * 历史数组（最新在前），为后续新旧报告对比做准备。旧的单份存档
 * （via:report:v1:）自动迁移为历史的第一版，并继续同步写最新版
 * 到旧 key，保持兼容。每只股票最多保留 12 个版本，防 localStorage 爆。
 */
import type { ResearchReport } from "./report";

const REPORT_KEY_PREFIX = "via:report:v1:";
const REPORT_HISTORY_KEY_PREFIX = "via:report-history:v1:";
const MAX_REPORT_VERSIONS = 12;

function isReport(value: unknown): value is ResearchReport {
  return Boolean(
    value &&
      typeof value === "object" &&
      Array.isArray((value as ResearchReport).sections) &&
      typeof (value as ResearchReport).generatedAt === "string",
  );
}

function loadLegacyReport(ticker: string): ResearchReport | null {
  try {
    const raw = window.localStorage.getItem(
      REPORT_KEY_PREFIX + ticker.toUpperCase(),
    );
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isReport(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** 全部历史版本，最新在前；无存档返回空数组 */
export function loadReportHistory(ticker: string): ResearchReport[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(
      REPORT_HISTORY_KEY_PREFIX + ticker.toUpperCase(),
    );
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const reports = parsed.filter(isReport);
        reports.sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
        if (reports.length > 0) return reports;
      }
    }
  } catch {
    // 历史损坏时退回旧单份存档
  }
  const legacy = loadLegacyReport(ticker);
  return legacy ? [legacy] : [];
}

/** 保存一份报告为最新版本，旧版本保留在历史里。返回保存后的版本数（失败返回 0） */
export function saveReport(report: ResearchReport): number {
  try {
    const ticker = report.ticker.toUpperCase();
    const history = loadReportHistory(ticker).filter(
      (r) => r.generatedAt !== report.generatedAt,
    );
    const next = [report, ...history].slice(0, MAX_REPORT_VERSIONS);
    window.localStorage.setItem(
      REPORT_HISTORY_KEY_PREFIX + ticker,
      JSON.stringify(next),
    );
    // 同步最新版到旧 key，兼容旧代码路径
    window.localStorage.setItem(
      REPORT_KEY_PREFIX + ticker,
      JSON.stringify(report),
    );
    return next.length;
  } catch {
    // 存储失败时静默降级（报告仍在当前页面可见）
    return 0;
  }
}

/** 最新一版报告 */
export function loadReport(ticker: string): ResearchReport | null {
  return loadReportHistory(ticker)[0] ?? null;
}

/**
 * 糙版多用户：每个浏览器生成一个匿名用户码，订阅列表同步到 Neon。
 * 换设备时输入同一用户码即可恢复；不同用户码互不影响。
 * 这不是账号系统——知道用户码的人就能读写该列表，仅作过渡。
 */
const USER_CODE_KEY = "via:user-code:v1";

export function getUserCode(): string {
  try {
    const existing = window.localStorage.getItem(USER_CODE_KEY);
    if (existing) return existing;
    const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    let code = "";
    const buf = new Uint32Array(8);
    window.crypto.getRandomValues(buf);
    for (const n of buf) code += chars[n % chars.length];
    window.localStorage.setItem(USER_CODE_KEY, code);
    return code;
  } catch {
    return "";
  }
}

export function setUserCode(code: string): void {
  try {
    window.localStorage.setItem(USER_CODE_KEY, code.toUpperCase());
  } catch {
    /* 忽略 */
  }
}

export async function pullSubscriptions(
  code: string,
): Promise<string[] | null | undefined> {
  // 返回数组=云端列表；null=云端尚无存档；undefined=拉取失败（不能据此覆盖云端）
  try {
    const res = await fetch(
      `/api/subscriptions?code=${encodeURIComponent(code)}`,
    );
    const data = await res.json();
    if (data?.status === "ok" && Array.isArray(data.tickers)) {
      saveSubscriptions(data.tickers);
      return data.tickers;
    }
    if (data?.status === "ok" && data.tickers === null) return null;
    return undefined;
  } catch {
    return undefined;
  }
}

export function pushSubscriptions(code: string, tickers: string[]): void {
  if (!code) return;
  fetch("/api/subscriptions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, tickers }),
  }).catch(() => {});
}
