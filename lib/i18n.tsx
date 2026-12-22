"use client";

/**
 * 轻量 i18n：中/英字典 + React context，localStorage 持久化，默认中文。
 * 只翻译 UI 框架文案；LLM 生成的报告内容不翻译，语言随生成时为准。
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type Lang = "zh" | "en";

const STORAGE_KEY = "via-lang";

const zh = {
  brand: "价值投资助手",
  brandSub: "活的投资论文",
  navHome: "首页",
  navSubscriptions: "我的订阅",
  navExplore: "报告库",
  navScreen: "选股筛选",
  heroKicker: "价值投资 · 长期主义",
  heroTitle: "远离喧嚣，寻找被低估的小众好公司",
  heroSubtitle:
    "我们信仰巴菲特与芒格的价值投资：买股票就是买生意的一部分，看护城河、管理层、负债与现金流，而不是猜明天的涨跌。这里没有 K 线图，没有日均线，没有热点追逐——只有从全市场财报里筛出的小众、优质、小市值潜力股，和一份份能读懂生意的深度报告。",
  heroPoint1Title: "只找宝藏小众股",
  heroPoint1: "市值 <$10B、远离大盘与新闻头条，指标干净程度分级排序，先读最可信的。",
  heroPoint2Title: "报告打开即读",
  heroPoint2: "深度报告批量预生成存库：核心结论先行、竞争矩阵、估值三情景，5 分钟读完。",
  heroPoint3Title: "订阅后只报变化",
  heroPoint3: "盯住你选的少数股票，基本面动摇或强化论文时才提醒，没变化就沉默。",
  entryScreen: "选股筛选",
  entryScreenDesc: "全市场基本面筛选，分诊分级找宝藏",
  entryReports: "报告库",
  entryReportsDesc: "已预生成的深度报告，点开即读",
  entrySubscriptions: "我的订阅",
  entrySubscriptionsDesc: "你盯住的股票与论文档案",
  subscriptionsEmpty: "还没有订阅。去选股筛选或报告库，看到喜欢的生意就订阅它。",
  subscriptionsTitle: "我的订阅",
  userCodeLabel: "你的用户码",
  userCodeDesc: "订阅列表按用户码存在云端。换设备时在下方输入同一用户码即可恢复；把用户码发给别人，对方就能看到同一份列表。",
  userCodePlaceholder: "输入用户码恢复订阅",
  userCodeApply: "恢复",
  userCodeApplied: "已切换到该用户码，订阅列表已同步。",
  userCodeInvalid: "用户码格式不对：需为 6–16 位字母或数字，请核对后重试。当前订阅未做任何更改。",
  subscriptionsSubtitle: "只盯你选的少数股票。点开看深度报告与论文档案。",
  footer:
    "价值投资助手 · 信息获取与整合工具，非投资建议。投资决策始终在人。",
  themeToLight: "切换到浅色",
  themeToDark: "切换到深色",

  // 主页
  homeTitle: "我的订阅",
  homeSubtitle:
    "只盯你选的少数股票。只有基本面变化动摇或强化投资论文时才提醒，没变化就沉默。",
  homeEmpty: "还没有订阅。在下方添加股票代码，或去「探索新股」看看。",
  thesisPrefix: "论文",
  healthStrengthening: "强化",
  healthNeutral: "中性",
  healthWeakening: "动摇",
  unsubscribe: "取消订阅",
  latestChange: "最近重要变化",
  affects: "影响",
  calmText: "近期无重要变化，论文平静。没有值得打扰你的事。",
  addTitle: "添加订阅",
  addDesc:
    "输入股票代码即可。订阅保存在本机浏览器；跑过深度研究的新股票会自动生成论文档案。",
  addPlaceholder: "如 BRK.B",
  tickerLabel: "股票代码",
  subscribe: "订阅",
  noticeUnsubscribed: (t: string) => `已取消订阅 ${t}。`,
  noticeBadTicker: "代码格式不对，请检查后重试。",
  noticeAlready: (t: string) => `${t} 已经在订阅列表里了。`,
  noticeSubscribed: (t: string) => `已订阅 ${t}。`,
  noticeSubscribedNoThesis: (t: string) =>
    `已订阅 ${t}。它还没有论文档案，去「探索新股」跑一次深度研究即可生成。`,

  // 探索页
  exploreTitle: "报告库",
  exploreSubtitle:
    "已预生成的深度报告，点开即读（结论先行、表格优先，5 分钟读完，含竞争矩阵与估值对比，不给买卖建议）。没有的股票可联系管理员申请研究。",
  explorePlaceholder: "输入股票代码，如 PLX",
  research: "查看报告",
  reportLibrary: "已存档报告",
  noReportYet: (t: string) => `${t} 暂无存档报告。如需研究，请联系管理员申请。`,
  libraryLoading: "正在加载报告库…",
  libraryEmpty: "报告库暂无报告。",
  librarySearchLabel: "筛选已存档报告",
  librarySearchPlaceholder: "按代码、公司名或关键词筛选，如 PLX / 酶 / 校车",
  libraryCount: (shown: number, total: number) =>
    shown === total ? `共 ${total} 份报告` : `显示 ${shown} / 共 ${total} 份报告`,
  libraryNoMatch: (q: string) => `没有与「${q}」匹配的报告，换个关键词试试。`,
  libraryClear: "清除筛选",
  libraryLoadFailed: "报告库加载失败，这不代表库里没有报告。",
  libraryRetry: "重试",
  researching: "研究中…",
  researchingTitle: (t: string) => `正在深度研究 ${t}`,
  researchingDesc:
    "正在取 EDGAR 财报数据并联网检索，通常需要 1–3 分钟，请勿关闭页面。",
  notEnabled: "深度研究尚未启用",
  requestFailed: "请求失败，网络或服务异常，请稍后重试。",
  step1: "从 SEC EDGAR 取财报与结构化财务数据（数字不许 LLM 编）",
  step2: "Gemini 联网检索：股价与估值、市场规模与竞争矩阵、护城河、管理层与诚信",
  step3: "结构化提取为八节简洁报告：核心结论先行，能用表格不用段落",
  subscribedOpen: "已订阅，打开论文档案 →",
  subscribeOneClick: "一键订阅",
  generatedAt: "生成于",
  estCost: "本次估算成本",
  tokensIn: "输入",
  tokensOut: "输出",
  allSources: "全部来源",
  source: "来源",
  kindFact: "事实",
  kindInference: "推断",
  kindUnknown: "未知",
  reportLangNote: "报告内容语言随生成时为准，切换界面语言不翻译报告正文。",

  // 详情页
  backToSubs: "← 返回我的订阅",
  deepReport: "深度研究报告",
  calmShort: "近期无重要变化，论文平静。",
  pendingResearch: "待深度研究",
  seedNote:
    "档案内容来自 2026-12-13 初步核查；在「探索新股」对这只股票跑一次深度研究并订阅后，这里会换成带来源引用的正式报告。",
  placeholderNote:
    "这只股票还没有论文档案。去「探索新股」跑一次深度研究并订阅，这里就会生成带来源引用的结构化定性分析。",
  reportNote:
    "报告由 Gemini 联网研究生成，结论带来源并区分事实/推断/未知；信息工具，非投资建议。",
  updateReport: "更新报告",
  generateReport: "生成深度报告",
  updatingReport: "更新中…",
  updateConfirm: (t: string) =>
    `重新深度研究 ${t}？通常 1–3 分钟，估算成本约 $0.26。旧报告不会被覆盖，会保留为历史版本供日后对比。`,
  generateConfirm: (t: string) =>
    `深度研究 ${t}？通常 1–3 分钟，估算成本约 $0.26。`,
  updateDone: "已更新为最新报告，旧版已保留为历史版本。",
  versionCount: (n: number) =>
    n > 1 ? `共 ${n} 个版本，旧版已保留` : "更新后旧版会保留为历史版本",
  savedAsNewVersion: "已保存为最新版本，旧报告保留在历史里。",

  // 筛选页
  screenTitle: "选股筛选",
  screenSubtitle:
    "只找小众、优质、小市值、远离大盘与新闻热点的股票。全市场基本面筛选（SEC EDGAR，TTM），默认按数据干净程度分诊排序：先读指标可信的，失真信号会被扣分标注。",
  screenAsOf: (d: string, n: number) => `数据快照 ${d} · 共 ${n} 只股票有完整指标`,
  screenLoading: "正在加载筛选快照…",
  screenLoadFailed: "快照加载失败，请稍后重试。",
  screenHits: (n: number) => `命中 ${n} 只`,
  screenShowFinancial: "含金融类（银行/保险/REIT，指标口径不适用）",
  screenHidePassed: "隐藏已标记不感兴趣",
  screenReset: "恢复默认条件",
  colTicker: "代码",
  colTriage: "分诊",
  tierA: "先读：生意简单，指标不像一次性",
  tierB: "便宜，但先核可持续性",
  tierC: "指标大概率失真或周期驱动",
  tierD: "微型股，流动性先行",
  tierLegend: "分诊分级（按数据干净程度，不是买卖建议）",
  newEntrant: "新入选",
  newEntrantsTitle: (n: number) => `本周新入选 ${n} 只`,
  batchGenerate: (n: number, cost: string) => `批量预生成这 ${n} 只报告（约 $${cost}）`,
  batchConfirm: (n: number, cost: string) => `将生成 ${n} 份深度报告，预计花费约 $${cost} Gemini 额度。继续？`,
  batchRunning: (done: number, total: number) => `生成中 ${done}/${total}…`,
  batchDone: "批量生成完成，报告已存库，点深度研究秒开。",
  colCompany: "公司",
  colPrice: "股价",
  colMarketCap: "市值",
  colEvFcf: "EV/FCF",
  colEvFcfLeases: "EV/FCF 含租赁",
  colRoic: "ROIC",
  colRevGrowth: "营收增速",
  colOpMargin: "营业利润率",
  colDebtEquity: "D/E",
  colInterestCov: "利息覆盖",
  colFcfMargin: "FCF 率",
  colPe: "PE",
  colDcf: "DCF估值",
  colMos: "安全边际价(70%)",
  colPriceToValue: "现价/估值",
  belowValue: "低于估值",
  belowMos: "低于70%",
  colActions: "操作",
  actResearch: "查看报告",
  actInterested: "感兴趣",
  actPass: "不感兴趣",
  actSubscribed: "已订阅",
  filterMarketCapMax: "市值 < $B（0=不限）",
  filterEvFcfMax: "EV/FCF <",
  filterRoicMin: "ROIC > %",
  filterRevGrowthMin: "营收增速 > %",
  filterOpMarginMin: "营业利润率 > %",
  filterDebtEquityMax: "D/E <",
  filterInterestCovMin: "利息覆盖 >",
  filterFcfPositive: "FCF > 0",
  screenMethodology: "口径说明",
  loginTitle: "登录",
  loginDesc: "这是私人工具，输入访问密码继续。",
  loginPassword: "访问密码",
  loginSubmit: "登录",
  loginChecking: "验证中…",
  loginFailed: "密码不对，请重试。",
  cachedReport: "这是已存档的报告，未重新生成（省一次研究费用）。",
  regenerate: "重新研究",
  stockInfo: "基础信息",
  infoPrice: "股价",
  infoMarketCap: "市值",
  infoPE: "市盈率 PE (TTM)",
  infoEvFcf: "EV/FCF",
  infoEvFcfLeases: "EV/FCF（含租赁）",
  info52w: "52 周区间",
  infoVolume: "成交量",
  infoSector: "行业",
  infoRevenue: "营收 (TTM)",
  infoRevGrowth: "营收增速",
  infoOpMargin: "经营利润率",
  infoFcfMargin: "FCF 利润率",
  infoRoic: "ROIC",
  infoDE: "负债/权益",
  infoInterestCoverage: "利息覆盖",
  infoSnapshotNote: "行情来自 Nasdaq；比率来自筛选快照（EDGAR TTM），截至",
};

export type Dict = typeof zh;

const en: Dict = {
  brand: "Value Investing Assistant",
  brandSub: "Living investment theses",
  navSubscriptions: "My Watchlist",
  navHome: "Home",
  navExplore: "Reports",
  navScreen: "Screen",
  heroKicker: "Value investing · Long-termism",
  heroTitle: "Away from the noise, find undervalued niche quality companies",
  heroSubtitle:
    "We follow Buffett and Munger: buying a stock is buying part of a business. We study moats, management, debt and cash flow — not tomorrow's price moves. No candlestick charts, no moving averages, no headline chasing. Just niche, quality, small-cap potential stocks screened from full-market filings, with deep reports that explain the business.",
  heroPoint1Title: "Only hidden-gem niche stocks",
  heroPoint1: "Under $10B market cap, away from mega-caps and headlines, triaged by data cleanliness.",
  heroPoint2Title: "Reports open instantly",
  heroPoint2: "Pre-generated deep reports: conclusion first, competition matrix, three-scenario valuation, 5-minute read.",
  heroPoint3Title: "Alerts only on change",
  heroPoint3: "We watch the few stocks you pick and speak up only when fundamentals move the thesis.",
  entryScreen: "Stock screen",
  entryScreenDesc: "Full-market fundamental screen with triage tiers",
  entryReports: "Report library",
  entryReportsDesc: "Pre-generated deep reports, open and read",
  entrySubscriptions: "My subscriptions",
  entrySubscriptionsDesc: "Stocks you watch and their thesis files",
  subscriptionsEmpty: "No subscriptions yet. Find a business you like in the screen or report library and subscribe.",
  subscriptionsTitle: "My subscriptions",
  userCodeLabel: "Your user code",
  userCodeDesc: "Subscriptions are stored in the cloud under this code. Enter the same code on another device to restore them.",
  userCodePlaceholder: "Enter a user code to restore",
  userCodeApply: "Restore",
  userCodeApplied: "Switched to that user code; subscriptions synced.",
  userCodeInvalid:
    "That code doesn't look right: it should be 6–16 letters or digits. Nothing was changed — check it and try again.",
  subscriptionsSubtitle: "Only the few stocks you pick. Open one for its deep report and thesis file.",
  footer:
    "Value Investing Assistant · An information tool, not investment advice. Decisions stay with the human.",
  themeToLight: "Switch to light theme",
  themeToDark: "Switch to dark theme",

  homeTitle: "My Watchlist",
  homeSubtitle:
    "Watch only the few stocks you choose. You hear from us only when fundamentals strengthen or shake the thesis — silence otherwise.",
  homeEmpty: "Nothing here yet. Add a ticker below, or head to Explore.",
  thesisPrefix: "Thesis ",
  healthStrengthening: "strengthening",
  healthNeutral: "neutral",
  healthWeakening: "weakening",
  unsubscribe: "Unsubscribe",
  latestChange: "Latest material change",
  affects: "affects",
  calmText: "No material changes lately. The thesis is quiet — nothing worth interrupting you for.",
  addTitle: "Add to watchlist",
  addDesc:
    "Enter a ticker. Subscriptions are stored in this browser; stocks you run deep research on get a thesis file automatically.",
  addPlaceholder: "e.g. BRK.B",
  tickerLabel: "Ticker symbol",
  subscribe: "Subscribe",
  noticeUnsubscribed: (t: string) => `Unsubscribed from ${t}.`,
  noticeBadTicker: "That ticker format looks wrong — please check and retry.",
  noticeAlready: (t: string) => `${t} is already on your watchlist.`,
  noticeSubscribed: (t: string) => `Subscribed to ${t}.`,
  noticeSubscribedNoThesis: (t: string) =>
    `Subscribed to ${t}. It has no thesis file yet — run deep research in Explore to generate one.`,

  exploreTitle: "Report library",
  exploreSubtitle:
    "Pre-generated deep reports, open and read instantly. For stocks without a report, contact the admin to request research.",
  explorePlaceholder: "Enter a ticker, e.g. PLX",
  research: "View report",
  reportLibrary: "Stored reports",
  noReportYet: (t: string) => `No stored report for ${t} yet. Contact the admin to request research.`,
  libraryLoading: "Loading report library…",
  libraryEmpty: "No reports stored yet.",
  librarySearchLabel: "Filter stored reports",
  librarySearchPlaceholder: "Filter by ticker, company or keyword, e.g. PLX / enzyme / bus",
  libraryCount: (shown: number, total: number) =>
    shown === total ? `${total} reports` : `Showing ${shown} of ${total} reports`,
  libraryNoMatch: (q: string) => `No reports match “${q}”. Try another keyword.`,
  libraryClear: "Clear filter",
  libraryLoadFailed: "The report library failed to load — that doesn't mean it's empty.",
  libraryRetry: "Retry",
  researching: "Researching…",
  researchingTitle: (t: string) => `Researching ${t}`,
  researchingDesc:
    "Fetching EDGAR financials and searching the web — usually 1–3 minutes. Please keep this page open.",
  notEnabled: "Deep research not enabled yet",
  requestFailed: "Request failed — network or service error. Please retry shortly.",
  step1: "Structured financials from SEC EDGAR (numbers are never invented by the LLM)",
  step2: "Gemini web research: price & valuation, market size & competitive matrix, moat, management integrity",
  step3: "Structured into an eight-section report: conclusion first, tables over paragraphs",
  subscribedOpen: "Subscribed — open thesis file →",
  subscribeOneClick: "Subscribe",
  generatedAt: "Generated",
  estCost: "estimated cost",
  tokensIn: "in",
  tokensOut: "out",
  allSources: "All sources",
  source: "Source",
  kindFact: "Fact",
  kindInference: "Inference",
  kindUnknown: "Unknown",
  reportLangNote:
    "Report content stays in the language it was generated in; switching the UI language does not translate it.",

  backToSubs: "← Back to watchlist",
  deepReport: "Deep research report",
  calmShort: "No material changes lately. The thesis is quiet.",
  pendingResearch: "Pending research",
  seedNote:
    "Based on a preliminary check on 2026-12-13. Run deep research on this stock in Explore and subscribe, and this page becomes the full sourced report.",
  placeholderNote:
    "No thesis file yet. Run deep research in Explore and subscribe to generate a structured, sourced analysis here.",
  reportNote:
    "Generated by Gemini web research; claims are sourced and labeled fact / inference / unknown. Information tool, not investment advice.",
  updateReport: "Update report",
  generateReport: "Generate deep report",
  updatingReport: "Updating…",
  updateConfirm: (t: string) =>
    `Re-run deep research on ${t}? Usually 1–3 minutes, estimated cost ~$0.26. The old report is kept as a previous version for later comparison.`,
  generateConfirm: (t: string) =>
    `Run deep research on ${t}? Usually 1–3 minutes, estimated cost ~$0.26.`,
  updateDone: "Updated to the latest report; the previous version is kept.",
  versionCount: (n: number) =>
    n > 1
      ? `${n} versions saved, previous ones kept`
      : "Updating keeps the old report as a previous version",
  savedAsNewVersion: "Saved as the latest version; the old report is kept in history.",

  screenTitle: "Stock screen",
  screenSubtitle:
    "Only niche, quality, small-cap stocks away from the mega-caps and headlines. Full-market fundamental screen (SEC EDGAR, TTM), sorted by data cleanliness: read the trustworthy metrics first, distortion signals are flagged.",
  screenAsOf: (d: string, n: number) => `Snapshot ${d} · ${n} stocks with complete metrics`,
  screenLoading: "Loading screen snapshot…",
  screenLoadFailed: "Failed to load snapshot. Please retry.",
  screenHits: (n: number) => `${n} matches`,
  screenShowFinancial: "Include financials (banks/insurance/REITs — metrics don't apply)",
  screenHidePassed: "Hide marked not interested",
  screenReset: "Reset to defaults",
  colTicker: "Ticker",
  colTriage: "Triage",
  tierA: "Read first: simple business, clean metrics",
  tierB: "Cheap, but verify sustainability",
  tierC: "Likely distorted or cyclical metrics",
  tierD: "Micro-cap, liquidity first",
  tierLegend: "Triage tiers (by data cleanliness, not investment advice)",
  newEntrant: "New",
  newEntrantsTitle: (n: number) => `${n} new entrants this week`,
  batchGenerate: (n: number, cost: string) => `Batch-generate these ${n} reports (~$${cost})`,
  batchConfirm: (n: number, cost: string) => `Generate ${n} deep reports for about $${cost} of Gemini quota. Continue?`,
  batchRunning: (done: number, total: number) => `Generating ${done}/${total}…`,
  batchDone: "Batch done. Reports are stored and open instantly.",
  colCompany: "Company",
  colPrice: "Price",
  colMarketCap: "Mkt cap",
  colEvFcf: "EV/FCF",
  colEvFcfLeases: "EV/FCF 含租赁",
  colRoic: "ROIC",
  colRevGrowth: "Rev growth",
  colOpMargin: "Op margin",
  colDebtEquity: "D/E",
  colInterestCov: "Int. coverage",
  colFcfMargin: "FCF margin",
  colPe: "PE",
  colDcf: "DCF value",
  colMos: "MoS price (70%)",
  colPriceToValue: "Price/value",
  belowValue: "Below value",
  belowMos: "Below 70%",
  colActions: "Actions",
  actResearch: "Research",
  actInterested: "Interested",
  actPass: "Pass",
  actSubscribed: "Subscribed",
  filterMarketCapMax: "Market cap < $B (0=any)",
  filterEvFcfMax: "EV/FCF <",
  filterRoicMin: "ROIC > %",
  filterRevGrowthMin: "Rev growth > %",
  filterOpMarginMin: "Op margin > %",
  filterDebtEquityMax: "D/E <",
  filterInterestCovMin: "Int. coverage >",
  filterFcfPositive: "FCF > 0",
  screenMethodology: "Methodology",
  loginTitle: "Sign in",
  loginDesc: "Private tool — enter the access password to continue.",
  loginPassword: "Access password",
  loginSubmit: "Sign in",
  loginChecking: "Checking…",
  loginFailed: "Wrong password, please retry.",
  cachedReport: "Saved report reused — no new research run.",
  regenerate: "Re-run research",
  stockInfo: "Key stats",
  infoPrice: "Price",
  infoMarketCap: "Market cap",
  infoPE: "PE ratio (TTM)",
  infoEvFcf: "EV/FCF",
  infoEvFcfLeases: "EV/FCF (incl. leases)",
  info52w: "52-week range",
  infoVolume: "Volume",
  infoSector: "Sector / industry",
  infoRevenue: "Revenue (TTM)",
  infoRevGrowth: "Revenue growth",
  infoOpMargin: "Operating margin",
  infoFcfMargin: "FCF margin",
  infoRoic: "ROIC",
  infoDE: "Debt / equity",
  infoInterestCoverage: "Interest coverage",
  infoSnapshotNote: "Quotes from Nasdaq; ratios from screen snapshot (EDGAR TTM) as of",
};

const DICTS: Record<Lang, Dict> = { zh, en };

/** 报告八节标题的英文名（报告正文不翻译，只翻框架标题） */
const SECTION_EN: Record<string, string> = {
  核心结论: "Core conclusion",
  生意与产品: "Business & products",
  股价与估值: "Price & valuation",
  基本面: "Fundamentals",
  护城河: "Moat",
  竞争矩阵: "Competitive matrix",
  管理层与诚信: "Management & integrity",
  风险与监控点: "Risks & watchpoints",
  "护城河 · 客户信号": "Moat · customer signals",
  "风险与监控点 · 失效条件": "Risks · thesis breakers",
};

export function sectionTitle(title: string, lang: Lang): string {
  return lang === "en" ? (SECTION_EN[title] ?? title) : title;
}

interface I18nCtx {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: Dict;
}

const Ctx = createContext<I18nCtx>({ lang: "zh", setLang: () => {}, t: zh });

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("zh");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "en" || saved === "zh") setLangState(saved);
    } catch {
      /* localStorage 不可用时保持默认中文 */
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* 忽略持久化失败 */
    }
  }, []);

  return (
    <Ctx.Provider value={{ lang, setLang, t: DICTS[lang] }}>
      {children}
    </Ctx.Provider>
  );
}

export function useI18n(): I18nCtx {
  return useContext(Ctx);
}
