/**
 * M1 种子数据：首批三只 healthcare 股票。
 *
 * 内容来源：DESIGN.md §11「首批三只速写」（2026-12-13 初步核查）。
 * 纪律：只写已核查的事实与数字；未知项一律标注「待深度研究」，
 * 不编造财务数字。M2 起由深度研究 pipeline 生成正式论文档案并存入
 * Neon Postgres，本文件届时退役为仅供开发的 fixture。
 */

export type ThesisHealth = "强化" | "中性" | "动摇";

export interface ThesisSection {
  /** 维度名，如「护城河」 */
  title: string;
  /** 一段话结论；未知时为「待深度研究」 */
  body: string;
  /** 是否仍待深度研究填充 */
  pending?: boolean;
}

export interface Stock {
  ticker: string;
  name: string;
  /** 一句话生意描述 */
  oneLiner: string;
  health: ThesisHealth;
  /** 健康度的一句理由 */
  healthReason: string;
  /** 最近一条重要变化；null 表示近期无重要变化（平静状态） */
  latestChange: {
    date: string;
    text: string;
    /** 影响论文的哪个维度 */
    dimension: string;
  } | null;
  /** 关键运营指标（已核查数字，带口径） */
  keyMetrics: { label: string; value: string }[];
  thesis: ThesisSection[];
}

const PENDING = "待深度研究";

export const SEED_STOCKS: Stock[] = [
  {
    ticker: "PACS",
    name: "PACS Group",
    oneLiner:
      "急性后护理/专业护理设施（SNF）运营商：收购经营不善的长期照护设施，改造成高 acuity 短期康复设施。",
    health: "中性",
    healthReason: "经营指标强，但内控重大缺陷整改尚未关闭，治理维度待观察。",
    latestChange: {
      date: "2026-12-13 核查",
      text: "内控重大缺陷（material weakness）整改中，预计 2026 年底关闭；股权激励费用大增。",
      dimension: "管理层与诚信",
    },
    keyMetrics: [
      { label: "设施规模", value: "355 家设施、20 个州" },
      { label: "Q3 2026 营收", value: "$15 亿" },
      { label: "入住率", value: "90.2%（行业平均 80.2%）" },
      { label: "成熟设施入住率", value: "93.1%" },
      { label: "CMS 质量星级", value: "78.9% 的设施为 4–5 星" },
      { label: "加州集中度", value: "42% 床位" },
    ],
    thesis: [
      { title: "核心结论", body: PENDING, pending: true },
      { title: "股价与估值", body: PENDING, pending: true },
      {
        title: "生意与产品",
        body: "运营专业护理设施（SNF），核心打法是收购经营不善的长期照护设施，改造成高 acuity 的短期康复设施，靠入住率与 skilled mix 提升赚钱。355 家设施、20 个州，Q3 2026 营收 $15 亿。",
      },
      {
        title: "护城河",
        body: "改造运营能力是主要壁垒的候选：整体入住率 90.2%，显著高于行业平均 80.2%，成熟设施达 93.1%。这是运营能力还是选址/收购眼光，护城河在变宽还是变窄——待深度研究用分 cohort 数据验证。",
      },
      { title: "竞争矩阵", body: PENDING, pending: true },
      {
        title: "管理层与诚信",
        body: "已知关注点：内控重大缺陷整改中（预计 2026 年底关闭）、股权激励费用大增。管理层言行一致性、资本配置历史、薪酬与股东利益是否一致——待深度研究。",
      },
      {
        title: "基本面",
        body: "负债水平与到期结构、现金流质量、ROIC——待深度研究（M2 从 SEC EDGAR 结构化数据取数，不许 LLM 编数字）。",
        pending: true,
      },
      {
        title: "护城河 · 客户信号",
        body: "CMS 质量星级 78.9% 的设施为 4–5 星，是客户价值的官方信号之一。逐设施星级、人员配置与检查缺陷趋势（CMS Care Compare）待 M4 行业采集器接入。",
      },
      {
        title: "风险与监控点",
        body: "内控重大缺陷未关闭；股权激励费用大增（稀释信号）；加州集中度 42% 床位，单一州政策/报销风险集中。其余红旗清单项（关联交易、审计师变更、债务到期墙等）待深度研究逐项核查。",
      },
      {
        title: "风险与监控点 · 失效条件",
        body: "待深度研究后与用户共同定稿。候选锚点：内控缺陷逾期未关闭或再次出现；成熟设施入住率/skilled mix 持续下滑；CMS 星级大面积降级。",
        pending: true,
      },
    ],
  },
  {
    ticker: "NUTX",
    name: "Nutex Health",
    oneLiner:
      "医生主导的微型医院/独立急诊中心运营商（28 家、12 个州），外加人口健康管理业务。",
    health: "动摇",
    healthReason: "就诊量增长但同院营收大幅下滑，利润核心依赖网络外收费与仲裁规则。",
    latestChange: {
      date: "2026-12-13 核查",
      text: "Q3 2026 同院营收同比 -20.1%，营收同比下滑、利润可持续性存疑。",
      dimension: "基本面",
    },
    keyMetrics: [
      { label: "医院设施", value: "28 家、12 个州" },
      { label: "Q3 2026 营收", value: "$2.18 亿" },
      { label: "Q3 同院营收", value: "同比 -20.1%" },
      { label: "利润核心", value: "网络外收费 + No Surprises Act 仲裁（IDR）" },
    ],
    thesis: [
      { title: "核心结论", body: PENDING, pending: true },
      { title: "股价与估值", body: PENDING, pending: true },
      {
        title: "生意与产品",
        body: "医生主导的微型医院/独立急诊中心，28 家设施分布在 12 个州，另有人口健康管理业务。Q3 2026 营收 $2.18 亿。利润核心是网络外收费与 No Surprises Act 独立争议解决（IDR）仲裁，而非与保险公司谈判的网络内费率。",
      },
      {
        title: "护城河",
        body: "选址与运营模式可能是壁垒，但当前利润结构高度依赖仲裁规则这一外部变量——这更像政策套利而非护城河。待深度研究区分「运营赚的钱」与「仲裁赚的钱」各占多少。",
      },
      { title: "竞争矩阵", body: PENDING, pending: true },
      {
        title: "管理层与诚信",
        body: "已知关注点：关联方房地产安排。创始人/领导层背景、言行一致性、资本配置历史——待深度研究。",
      },
      {
        title: "基本面",
        body: "就诊量增长但 Q3 同院营收同比 -20.1%，量价背离。负债、现金流质量、应收账款（仲裁回款周期）——待深度研究从 EDGAR 取数核查。",
      },
      {
        title: "护城河 · 客户信号",
        body: "微型医院的患者体验（等待时间、账单争议）是关键一手信号。Google Places 评价差评主题与趋势待 M4 行业采集器接入，须标注样本量。",
        pending: true,
      },
      {
        title: "风险与监控点",
        body: "营收同比下滑、利润可持续性存疑；网络外模式依赖 IDR 仲裁规则，政策风险高；关联方房地产安排需核查公允性。其余红旗清单项待深度研究逐项核查。",
      },
      {
        title: "风险与监控点 · 失效条件",
        body: "待深度研究后与用户共同定稿。候选锚点：IDR 仲裁规则收紧或回款率下降；同院营收持续下滑；应收账款增速持续快于营收。",
        pending: true,
      },
    ],
  },
  {
    ticker: "ENSG",
    name: "Ensign Group",
    oneLiner:
      "专业护理 + 老年生活运营商，去中心化运营，靠收购改造实现增长。",
    health: "强化",
    healthReason: "同店入住率与 skilled mix 双升、CMS 星级领先；大额并购是近期监控重点。",
    latestChange: {
      date: "2026-12-09",
      text: "宣布 $10.6 亿收购 Cantex 德州 38 家设施，预计 2027-03 交割，交割后净债务/EBITDA 约 1.2x。",
      dimension: "基本面 / 竞争矩阵",
    },
    keyMetrics: [
      { label: "设施规模", value: "398+ 家设施、17–18 个州" },
      { label: "Q3 2026 营收", value: "$14.8 亿" },
      { label: "同店入住率", value: "84.1%" },
      { label: "skilled mix 收入", value: "同比 +10.7%" },
      { label: "CMS 质量星级", value: "80%+ 设施为 4–5 星" },
    ],
    thesis: [
      { title: "核心结论", body: PENDING, pending: true },
      { title: "股价与估值", body: PENDING, pending: true },
      {
        title: "生意与产品",
        body: "专业护理（SNF）加老年生活，去中心化运营模式，增长靠持续收购并改造设施。398+ 家设施、17–18 个州，Q3 2026 营收 $14.8 亿。",
      },
      {
        title: "护城河",
        body: "去中心化运营文化与收购改造能力是壁垒候选：同店入住率 84.1%、skilled mix 收入同比 +10.7%、80%+ 设施 CMS 4–5 星。护城河宽度与可复制性待深度研究验证。",
      },
      { title: "竞争矩阵", body: PENDING, pending: true },
      {
        title: "管理层与诚信",
        body: "资本配置是核心观察项：2026-12-09 宣布 $10.6 亿收购 Cantex 德州 38 家设施。历史并购回报、言行一致性、薪酬结构——待深度研究。",
      },
      {
        title: "基本面",
        body: "Cantex 交易预计 2027-03 交割，交割后净债务/EBITDA 约 1.2x。负债到期结构、现金流质量、ROIC 待深度研究从 EDGAR 取数核查。",
      },
      {
        title: "护城河 · 客户信号",
        body: "80%+ 设施 CMS 质量星级 4–5 星。逐设施星级、人员配置与检查缺陷趋势（CMS Care Compare）待 M4 行业采集器接入。",
      },
      {
        title: "风险与监控点",
        body: "大额并购整合与杠杆是近期监控重点（$10.6 亿 Cantex 交易）。其余红旗清单项（关联交易、稀释、审计、债务到期墙等）待深度研究逐项核查。",
      },
      {
        title: "风险与监控点 · 失效条件",
        body: "待深度研究后与用户共同定稿。候选锚点：Cantex 整合不及预期或杠杆超预期；同店入住率/skilled mix 掉头；CMS 星级大面积降级。",
        pending: true,
      },
    ],
  },
];

export function getSeedStock(ticker: string): Stock | undefined {
  return SEED_STOCKS.find((s) => s.ticker === ticker.toUpperCase());
}

/** 用户手动添加的、尚无论文档案的股票占位 */
export function placeholderStock(ticker: string): Stock {
  const t = ticker.toUpperCase();
  return {
    ticker: t,
    name: t,
    oneLiner: "尚无论文档案，待深度研究（M2 接入）后生成。",
    health: "中性",
    healthReason: "尚未研究，无判断。",
    latestChange: null,
    keyMetrics: [],
    thesis: [
      "核心结论",
      "生意与产品",
      "股价与估值",
      "基本面",
      "护城河",
      "竞争矩阵",
      "管理层与诚信",
      "风险与监控点",
    ].map((title) => ({ title, body: PENDING, pending: true })),
  };
}
