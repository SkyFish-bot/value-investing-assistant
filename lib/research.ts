/**
 * 深度研究 pipeline（仅服务端）。
 *
 * 流程：
 * 1. SEC EDGAR 取结构化财务数据（最近年报 + 近 5 年趋势 + 最近一季）
 * 2. Gemini 强模型 + Google Search Grounding 联网检索，按新八节结构
 *    写简洁报告（3000–4500 字、结论先行、表格优先，见 DESIGN.md §2/§6）
 * 3. Gemini 快模型把报告结构化提取为 JSON（保留表格、带来源）
 *
 * 为什么分两步：Gemini API 中 Search Grounding（tools）与 JSON 结构化输出
 * 不能在同一次调用里同时使用。因此先 grounding 成文、再无工具结构化提取，
 * 来源 URL 从第 2 步的 groundingMetadata 中取出并传给第 3 步引用。
 */

import { DEEP_MODEL, FAST_MODEL, getGeminiClient, toUsageRecord } from "./gemini";
import { fetchEdgarFinancials } from "./edgar";
import {
  REPORT_SECTIONS,
  type ResearchReport,
  type ReportSection,
  type UsageRecord,
} from "./report";

const SYSTEM_RULES = `你是一名价值投资研究助手，继承巴菲特与芒格的理念：关注长期价值、护城河、管理层诚信、负债与现金流、公司文化是否围绕给客户创造价值。

读者是没时间的上班族。不要写论文，不要正式长文：简洁、抓重点、结论先行、能用表格不用段落。

硬性纪律：
1. 你是信息获取与整合助手，绝不给出买入/卖出/持有建议。可以给带假设的 fair value 区间（保守/基准/乐观三情景），但区间是假设的函数、假设变区间变，必须逐情景写明假设并明确标注；机构评级/目标价可引用但须标注来源机构与日期，且与自有区间分开呈现。
2. 财务数字只能引用用户消息中提供的 SEC EDGAR 结构化数据，并注明口径与时点；股价、市值、PE/PS、市场规模等市场数据必须来自联网检索并标注日期与来源，查不到写「未知」，绝不凭记忆编数字。
3. 事实/推断/未知轻量化标注：只标关键结论，不必每句都标。
4. 查不到的信息明确说查不到，不许用常识填空。
5. 输出语言：中文。全文 3000–4500 字，5 分钟能读完；每节先一句加粗判断，再给证据；每节不超过 4 条要点。`;

function buildResearchPrompt(
  ticker: string,
  companyName: string | null,
  financialsText: string,
): string {
  return `研究美股公司 ${ticker}${companyName ? `（${companyName}）` : ""}，联网搜索最新公开信息，写一份简洁的深度研究报告。读者没时间读论文：全文 3000–4500 字，每节先一句加粗判断、再证据，能用表格不用段落。

已由代码从 SEC EDGAR 取到的结构化财务数据（财务数字只能用这些，注明口径）：
${financialsText}

按以下八节组织（标题照用）：
${REPORT_SECTIONS.map((d, i) => `${i + 1}. ${d}`).join("\n")}

每节要求：
1. 核心结论：先提出这家公司当前最关键的中心问题（如「困境反转还是危机仍存」），一句话判断 + 3 条最重要理由。
2. 生意与产品：卖什么、给谁、怎么赚钱、创始人/现任管理者是谁（一行）；分部/产品线用小表格或分行列清，标各自是现金流基石还是增长弹性；写明本公司市场份额（标口径与来源，查不到写未知）。
3. 股价与估值：联网查最新股价（标日期）、市值、PE（TTM）/PS/PB、行业平均 PE、主要同业 PE，做对比小表格；再给 fair value 三情景区间（保守/基准/乐观），每情景写明关键假设（营收增速、利润率、折现率或目标 PE 倍数及依据），用表格呈现区间与当前股价对比，结论一句便宜还是贵。明确标注：区间是假设的函数、假设变区间变；不给买卖建议。查不到的数据写未知，假设不得伪装成事实。
4. 基本面：用提供的 EDGAR 趋势数据做表格（近 5 年 + 最近一季：营收/净利润/经营现金流），加现金与负债一句；强制拆一次性 vs 经常性收入与利润（里程碑、处置收益、仲裁回款等单独列，说明剔除后主营的真实增速与利润率）；写 ROIC（标计算口径，数据不足写未知）并与主要同行对比一句；利润率来源拆解（定价/规模/成本/结构）与可持续性判断。
5. 护城河：判断是「窄而深」还是「宽」，依据是什么，短板在哪（一句判断 + 2–3 条证据，含客户/患者/用户一手信号：评价差评主题、官方质量评级如 CMS 星级，标样本意识）。
6. 竞争矩阵（必须细化，五要素齐全）：① 潜在市场总规模 TAM（多少亿美元，标来源与年份）② 目前已开拓/已实现的市场规模 ③ 主要竞争对手逐个表格列：对手、产品/业务、规模或份额、相对本公司的优劣势 ④ 本公司与行业平均 PE 对比（与第 3 节呼应）⑤ 最后两个明确结论：竞争潜力大不大（市场天花板与渗透空间）；股价相对对手便宜还是贵。
7. 管理层与诚信：创始人/管理者背景一行；言行一致性、资本配置（并购/回购/分红/稀释历史）、薪酬与股东利益；黑历史与红旗（监管处罚、诉讼、更名/借壳、关联交易、内控缺陷、审计问题、高管减持等）合并到这里简述，有则点名并标年份、无则一句带过。
8. 风险与监控点：最大 3–4 个风险；论文失效条件（什么发生说明判断错了）；该盯的指标与事件日期（如财报日、政策节点、交割日）。

不要在八节之外加长篇引言或总结；来源由系统另行附上，正文只需在关键数字后简注口径/日期。`;
}

const REPORT_JSON_SCHEMA = {
  type: "object",
  properties: {
    oneLiner: { type: "string", description: "一句话生意描述" },
    sections: {
      type: "array",
      items: {
        type: "object",
        properties: {
          dimension: { type: "string", enum: [...REPORT_SECTIONS] },
          summary: { type: "string", description: "该节一句加粗判断（不含 ** 符号）" },
          claims: {
            type: "array",
            items: {
              type: "object",
              properties: {
                text: { type: "string" },
                kind: { type: "string", enum: ["事实", "推断", "未知"] },
                sources: {
                  type: "array",
                  items: { type: "string" },
                  description: "来源 URL，只能从给定来源列表中选",
                },
              },
              required: ["text", "kind", "sources"],
            },
          },
          table: {
            type: ["object", "null"],
            properties: {
              headers: { type: "array", items: { type: "string" } },
              rows: {
                type: "array",
                items: { type: "array", items: { type: "string" } },
              },
            },
            required: ["headers", "rows"],
          },
        },
        required: ["dimension", "summary", "claims", "table"],
      },
    },
  },
  required: ["oneLiner", "sections"],
} as const;

export async function runDeepResearch(ticker: string): Promise<ResearchReport> {
  const ai = getGeminiClient();
  const usage: UsageRecord[] = [];

  const edgar = await fetchEdgarFinancials(ticker);
  const lines = edgar.financials.map((f) => `- ${f.label}：${f.value}（${f.basis}）`);
  for (const t of edgar.trend) {
    lines.push(`- ${t.label}趋势：${t.points.map((p) => `${p.period} ${p.value}`).join("；")}`);
  }
  const financialsText = lines.length ? lines.join("\n") : `（无：${edgar.note}）`;

  const draftRes = await ai.models.generateContent({
    model: DEEP_MODEL,
    contents: buildResearchPrompt(ticker, edgar.companyName, financialsText),
    config: {
      systemInstruction: SYSTEM_RULES,
      tools: [{ googleSearch: {} }],
      temperature: 0.3,
    },
  });
  usage.push(toUsageRecord("联网检索成文", DEEP_MODEL, "deep", draftRes.usageMetadata));
  const draft = draftRes.text?.trim();
  if (!draft) throw new Error("深度研究报告生成失败（模型未返回内容）");

  const chunks = draftRes.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const sourceMap = new Map<string, string>();
  for (const c of chunks) {
    if (c.web?.uri) sourceMap.set(c.web.uri, c.web.title ?? c.web.uri);
  }
  const sources = [...sourceMap.entries()].map(([url, title]) => ({ title, url }));

  const extractRes = await ai.models.generateContent({
    model: FAST_MODEL,
    contents: `把下面这份简洁研究报告结构化提取为 JSON，不要扩写、不要改判断：
- 八节齐全，顺序为：${REPORT_SECTIONS.join("、")}；没覆盖的节 summary 写「未知，待进一步研究」，claims 给一条 kind=未知，table 为 null。
- summary 是每节那句加粗判断（去掉 **）。
- claims 每节最多 4 条，保留关键结论，kind 按事实/推断/未知标注。
- 报告中的表格原样提取到 table（headers + rows，单元格为纯文本）；无表格的节 table 为 null。
- sources 只能从下面来源列表中选 URL，不要编造；无对应来源的结论 sources 为空数组。
- 不得出现买卖建议；fair value 三情景区间与机构评级引用可保留（须标假设/来源）。

来源列表：
${sources.map((s) => `- ${s.title} ${s.url}`).join("\n") || "（无）"}

研究报告：
${draft}`,
    config: {
      systemInstruction: SYSTEM_RULES,
      responseMimeType: "application/json",
      responseJsonSchema: REPORT_JSON_SCHEMA,
      temperature: 0.1,
    },
  });
  usage.push(toUsageRecord("结构化提取", FAST_MODEL, "fast", extractRes.usageMetadata));

  let parsed: { oneLiner?: string; sections?: ReportSection[] };
  try {
    parsed = JSON.parse(extractRes.text ?? "");
  } catch {
    throw new Error("结构化提取失败（模型未返回合法 JSON）");
  }

  const validUrls = new Set(sources.map((s) => s.url));
  const sections: ReportSection[] = REPORT_SECTIONS.map((dimension) => {
    const found = parsed.sections?.find((s) => s.dimension === dimension);
    if (!found) {
      return {
        dimension,
        summary: "未知，待进一步研究。",
        claims: [{ text: "该节本次研究未覆盖。", kind: "未知" as const, sources: [] }],
        table: null,
      };
    }
    return {
      dimension,
      summary: found.summary,
      claims: (found.claims ?? []).slice(0, 4).map((c) => ({
        text: c.text,
        kind: c.kind,
        sources: (c.sources ?? []).filter((u) => validUrls.has(u)),
      })),
      table:
        found.table && found.table.headers?.length && found.table.rows?.length
          ? found.table
          : null,
    };
  });

  return {
    ticker,
    companyName: edgar.companyName ?? ticker,
    oneLiner: parsed.oneLiner ?? "待补充",
    generatedAt: new Date().toISOString(),
    financials: edgar.financials,
    financialsNote: edgar.note,
    trend: edgar.trend,
    sections,
    sources,
    usage,
    totalEstimatedCostUsd: usage.reduce((s, u) => s + u.estimatedCostUsd, 0),
  };
}
