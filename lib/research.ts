/**
* 深度研究 pipeline（仅服务端）。
*
* 流程：
* 1. SEC EDGAR 取结构化财务数据（代码取数，数字不许 LLM 编）
* 2. Gemini 强模型 + Google Search Grounding 联网检索，写研究底稿
* 3. Gemini 快模型把底稿结构化提取为 JSON（八维度、带来源、标事实/推断/未知）
*
* 为什么分两步：Gemini API 中 Search Grounding（tools）与 JSON 结构化输出
* （responseMimeType/responseJsonSchema）不能在同一次调用里同时使用，
* 强行组合会报错或被忽略。因此先 grounding 成文、再无工具结构化提取，
* 来源 URL 从第 2 步的 groundingMetadata 中取出并随底稿传给第 3 步引用。
*/

import { DEEP_MODEL, FAST_MODEL, getGeminiClient, toUsageRecord} from "./gemini";
import { fetchEdgarFinancials} from "./edgar";
import {
THESIS_DIMENSIONS,
type ResearchReport,
type ReportSection,
type UsageRecord,
} from "./report";

const SYSTEM_RULES = `你是一名价值投资研究助手，继承巴菲特与芒格的理念：关注长期价值、护城河、管理层诚信、负债与现金流、公司文化是否围绕给客户创造价值。

硬性纪律：
1. 你是信息获取与整合助手，绝不给出买入/卖出/持有建议，不给目标价，不做估值结论。
2. 财务数字只能引用用户消息中提供的 SEC EDGAR 结构化数据；没有提供的一律写「未知」，绝不凭记忆编数字。
3. 每条结论区分（有来源支撑）、（基于事实的判断）、（查不到）。
4. 查不到的信息明确说查不到，不许用常识填空。
5. 输出语言：中文。
6. 红旗清单逐项核查：关联交易、股权稀释、审计师变更/财报重述/内控缺陷、管理层言行不一致、债务到期墙、应收/存货增速快于营收、经营现金流与净利润背离、高管异常减持、监管调查/重大诉讼。`;

function buildResearchPrompt(
ticker: string,
companyName: string | null,
financialsText: string,
): string {
return `请深度研究美股公司 ${ticker}${companyName? `（${companyName}）`: ""}，联网搜索最新公开信息（财报、新闻、管理层言论、客户/患者/用户评价、竞争动态、监管与政策），写一份研究底稿。

已由代码从 SEC EDGAR 取到的结构化财务数据（引用数字时只能用这些，并注明口径）：
${financialsText}

底稿按以下八个维度组织，每维度写综合判断 + 支撑结论，结论标注//：
${THESIS_DIMENSIONS.map((d, i) => `${i + 1}. ${d}`).join("\n")}

其中：
- 「文化与客户价值」要找一手信号：客户/患者/用户评价的差评主题与趋势、员工评价、官方质量评级（如 healthcare 的 CMS 星级与检查缺陷），标注样本量意识，不只看平均分。
- 「管理层与诚信」要查言行一致性记录、资本配置历史（并购/回购/分红质量）、薪酬与股东利益是否一致。
- 「风险红旗」按系统指令中的红旗清单逐项交代，查不到的项写。
- 「论文失效条件」列出什么事情发生说明看好这家公司的判断错了（可观测的锚点）。

底稿开头用一句话说清这家公司卖什么、卖给谁、为什么客户付钱。`;
}

const REPORT_JSON_SCHEMA = {
type: "object",
properties: {
oneLiner: { type: "string", description: "一句话生意描述"},
sections: {
type: "array",
items: {
type: "object",
properties: {
dimension: { type: "string", enum: [...THESIS_DIMENSIONS]},
summary: { type: "string", description: "该维度一段话综合判断"},
claims: {
type: "array",
items: {
type: "object",
properties: {
text: { type: "string"},
kind: { type: "string", enum: ["事实", "推断", "未知"]},
sources: {
type: "array",
items: { type: "string"},
description: "支撑该结论的来源 URL，只能从给定来源列表中选",
},
},
required: ["text", "kind", "sources"],
},
},
},
required: ["dimension", "summary", "claims"],
},
},
},
required: ["oneLiner", "sections"],
} as const;

export async function runDeepResearch(
ticker: string,
): Promise<ResearchReport> {
const ai = getGeminiClient();
const usage: UsageRecord[] = [];

// 1. EDGAR 取数（失败不阻断，标注未知）
const edgar = await fetchEdgarFinancials(ticker);
const financialsText = edgar.financials.length
? edgar.financials
.map((f) => `- ${f.label}：${f.value}（${f.basis}）`)
.join("\n")
: `（无：${edgar.note}）`;

// 2. Grounding 检索成文（强模型）
const draftRes = await ai.models.generateContent({
model: DEEP_MODEL,
contents: buildResearchPrompt(ticker, edgar.companyName, financialsText),
config: {
systemInstruction: SYSTEM_RULES,
tools: [{ googleSearch: {}}],
temperature: 0.3,
},
});
usage.push(
toUsageRecord("联网检索研究底稿", DEEP_MODEL, "deep", draftRes.usageMetadata),
);
const draft = draftRes.text?.trim();
if (!draft) throw new Error("深度研究底稿生成失败（模型未返回内容）");

// 来源从 groundingMetadata 取出（真实检索来源，非模型自述）
const chunks =
draftRes.candidates?.[0]?.groundingMetadata?.groundingChunks?? [];
const sourceMap = new Map<string, string>();
for (const c of chunks) {
if (c.web?.uri) sourceMap.set(c.web.uri, c.web.title?? c.web.uri);
}
const sources = [...sourceMap.entries()].map(([url, title]) => ({
title,
url,
}));

// 3. 结构化提取（快模型，无工具；与 grounding 分开的原因见文件头注释）
const extractRes = await ai.models.generateContent({
model: FAST_MODEL,
contents: `把下面这份研究底稿结构化提取为 JSON。要求：
- 八个维度齐全，顺序为：${THESIS_DIMENSIONS.join("、")}；底稿没覆盖的维度 summary 写「未知，待进一步研究」，claims 给一条 kind=未知。
- 每条结论保留//标注到 kind 字段。
- sources 只能从下面来源列表中选 URL，不要编造 URL；无对应来源的结论 sources 为空数组。
- 不得出现买卖建议或目标价；底稿若有，删去。
- 数字只能保留底稿中已注明口径的 EDGAR 数字。

来源列表：
${sources.map((s) => `- ${s.title} ${s.url}`).join("\n") || "（无）"}

研究底稿：
${draft}`,
config: {
systemInstruction: SYSTEM_RULES,
responseMimeType: "application/json",
responseJsonSchema: REPORT_JSON_SCHEMA,
temperature: 0.1,
},
});
usage.push(
toUsageRecord("结构化提取", FAST_MODEL, "fast", extractRes.usageMetadata),
);

let parsed: { oneLiner?: string; sections?: ReportSection[]};
try {
parsed = JSON.parse(extractRes.text?? "");
} catch {
throw new Error("结构化提取失败（模型未返回合法 JSON）");
}

// 校验并补齐八维度，过滤编造来源
const validUrls = new Set(sources.map((s) => s.url));
const sections: ReportSection[] = THESIS_DIMENSIONS.map((dimension) => {
const found = parsed.sections?.find((s) => s.dimension === dimension);
if (!found) {
return {
dimension,
summary: "未知，待进一步研究。",
claims: [{ text: "该维度本次研究未覆盖。", kind: "未知", sources: []}],
};
}
return {
dimension,
summary: found.summary,
claims: (found.claims?? []).map((c) => ({
text: c.text,
kind: c.kind,
sources: (c.sources?? []).filter((u) => validUrls.has(u)),
})),
};
});

return {
ticker,
companyName: edgar.companyName?? ticker,
oneLiner: parsed.oneLiner?? "待补充",
generatedAt: new Date().toISOString(),
financials: edgar.financials,
financialsNote: edgar.note,
sections,
sources,
usage,
totalEstimatedCostUsd: usage.reduce((s, u) => s + u.estimatedCostUsd, 0),
};
}
