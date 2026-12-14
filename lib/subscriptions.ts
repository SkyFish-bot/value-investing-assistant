/**
 * 订阅管理（M1 占位实现）。
 *
 * M1 用 localStorage 持久化订阅的代码列表，仅为打通 UI 流程。
 * M2 起换成 Neon Postgres（见 DESIGN.md §7 的 subscriptions 表），
 * 本模块的函数签名保持不变，内部实现替换为 API 调用。
 */

const STORAGE_KEY = "via:subscriptions:v1";

/** 首批默认订阅（DESIGN.md §11 已定决策） */
export const DEFAULT_SUBSCRIPTIONS = ["PACS", "NUTX", "ENSG"];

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
 */
import type { ResearchReport } from "./report";

const REPORT_KEY_PREFIX = "via:report:v1:";

export function saveReport(report: ResearchReport): void {
  try {
    window.localStorage.setItem(
      REPORT_KEY_PREFIX + report.ticker.toUpperCase(),
      JSON.stringify(report),
    );
  } catch {
    // 存储失败时静默降级（报告仍在探索页可见）
  }
}

export function loadReport(ticker: string): ResearchReport | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(
      REPORT_KEY_PREFIX + ticker.toUpperCase(),
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ResearchReport;
    return parsed && Array.isArray(parsed.sections) ? parsed : null;
  } catch {
    return null;
  }
}
