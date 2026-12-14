# 价值投资助手（Value Investing Assistant）

一款小型、个人使用的 LLM 价值投资助手，继承巴菲特与芒格的价值投资理念。

它不追逐实时股价、不做全市场扫描、不推荐买或不买。它为你关注的少数股票维护一份**活的投资论文（Living Thesis）**档案——护城河、竞争格局、管理层与诚信、负债与现金流、文化与客户价值、风险红旗、论文失效条件——每日把新信息与论文对比，只有动摇或强化论文的变化才提醒，没变化就沉默。

> 信息获取与整合工具，非投资建议。投资决策始终在人。

完整设计见 [DESIGN.md](./DESIGN.md)。

## 当前状态：M1 骨架

- ✅ 主页：订阅列表，种子数据为首批三只 healthcare 股票
  - **PACS**（PACS Group）— 专业护理设施，论文中性（内控整改待关闭）
  - **NUTX**（Nutex Health）— 微型医院，论文动摇（同院营收下滑、依赖仲裁规则）
  - **ENSG**（Ensign Group）— 专业护理 + 老年生活，论文强化（$10.6 亿 Cantex 并购监控中）
- ✅ 股票详情页 `/stocks/[ticker]`：论文档案结构，未核查项标注「待深度研究」
- ✅ 探索页 `/explore`：输入代码的界面与流程说明（深度研究 M2 接入，当前为占位状态，不编造数据）
- ✅ 订阅添加/移除：M1 用 localStorage 持久化，M2 起换 Neon Postgres
- ⏳ M2：SEC EDGAR + 深度研究 pipeline、结构化报告、一键订阅
- ⏳ M3：每日扫描、变化检测、站内提醒
- ⏳ M4：healthcare 行业采集器（CMS Care Compare 星级/缺陷、入住率/skilled mix、政策监控）
- ⏳ M5：PWA 打磨、成本仪表、部署 Google Cloud Run

## 技术栈

- Next.js（App Router）+ TypeScript，纯 CSS（无 UI 框架依赖），移动端优先
- 规划：Neon Postgres、Google Cloud Run、Gemini API（模型分级）、SEC EDGAR

## 本地运行

需要 Node.js 20+。

```bash
npm install
npm run dev
```

打开 http://localhost:3000 即可。手机上试用可把电脑与手机连同一 Wi-Fi 后访问电脑的局域网地址（`npm run dev -- -H 0.0.0.0`）。

生产构建：

```bash
npm run build
npm run start
```

## 数据纪律

- 财务数字只来自结构化数据源（SEC EDGAR 等），LLM 只做解读，禁止编造数字
- 每条结论带来源；区分事实、推断与未知；查不到就写「待深度研究」
- 密钥永不进仓库：本地用 `.env.local`（已被 .gitignore 排除），线上用 GCP Secret Manager
