/**
 * Gemini 客户端封装（仅服务端使用，切勿在客户端组件中 import）。
 *
 * - API key 只从环境变量 GEMINI_API_KEY 读取，绝不硬编码、不进仓库。
 * - 模型分级（DESIGN.md §6）：深度研究默认 gemini-4-neon，
 *   每日巡检/结构化提取默认 gemini-3.8-flash，均可用环境变量覆盖。
 * - 成本估算单价（美元/百万 token，2026-12 价格）：
 *   Neon $3 输入 / $15 输出；Flash $0.75 输入 / $3.75 输出。
 *   覆盖模型时单价按档位估算，仅作量级参考。
 */

import { GoogleGenAI } from "@google/genai";
import type { UsageRecord } from "./report";

export const DEEP_MODEL = process.env.GEMINI_DEEP_MODEL ?? "gemini-4-neon";
export const FAST_MODEL = process.env.GEMINI_FAST_MODEL ?? "gemini-3.8-flash";

const PRICING: Record<string, { input: number; output: number }> = {
  deep: { input: 3, output: 15 },
  fast: { input: 0.75, output: 3.75 },
};

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

let client: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY 未配置");
  }
  if (!client) {
    client = new GoogleGenAI({ apiKey });
  }
  return client;
}

interface UsageMetadataLike {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
}

/** 把一次调用的 usageMetadata 换算成用量与估算成本记录 */
export function toUsageRecord(
  step: string,
  model: string,
  tier: "deep" | "fast",
  usage: UsageMetadataLike | undefined,
): UsageRecord {
  const promptTokens = usage?.promptTokenCount ?? 0;
  // 思考 token 按输出价计费（Gemini 计费口径）
  const outputTokens =
    (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0);
  const price = PRICING[tier];
  const estimatedCostUsd =
    (promptTokens / 1_000_000) * price.input +
    (outputTokens / 1_000_000) * price.output;
  return { step, model, promptTokens, outputTokens, estimatedCostUsd };
}
