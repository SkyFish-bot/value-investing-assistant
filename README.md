# 价值投资助手（Value Investing Assistant）

一款小型、个人使用的 LLM 价值投资助手，继承巴菲特与芒格的价值投资理念。

**定位：只找小众、潜力、优质、小市值、不为人知、远离大盘与新闻热点的股票。** 筛选默认市值 <$10B 并按数据干净程度分诊排序（失真信号扣分标注），深度研究报告批量预生成存库、在线秒开。

它不追逐实时股价、不做全市场扫描、不推荐买或不买。它为你关注的少数股票维护一份**活的投资论文（Living Thesis）**档案——护城河、竞争格局、管理层与诚信、负债与现金流、文化与客户价值、风险红旗、论文失效条件——每日把新信息与论文对比，只有动摇或强化论文的变化才提醒，没变化就沉默。

> 信息获取与整合工具，非投资建议。投资决策始终在人。

完整设计见 [DESIGN.md](./DESIGN.md)。

## 当前状态：M2 深度研究 pipeline

- ✅ 主页：订阅列表，种子数据为首批三只 healthcare 股票
  - **PACS**（PACS Group）— 专业护理设施，论文中性（内控整改待关闭）
  - **NUTX**（Nutex Health）— 微型医院，论文动摇（同院营收下滑、依赖仲裁规则）
  - **ENSG**（Ensign Group）— 专业护理 + 老年生活，论文强化（$10.6 亿 Cantex 并购监控中）
- ✅ 股票详情页 `/stocks/[ticker]`：论文档案结构；已生成深度研究报告时以报告为准，覆盖种子占位
- ✅ 探索页 `/explore`：输入代码 → 深度研究 → 八节简洁报告（结论先行、竞争矩阵、估值对比） → 一键订阅
- ✅ 深度研究 pipeline：SEC EDGAR 结构化财务数据（代码取数）+ Gemini 强模型
  （默认 `gemini-4-neon`）Google Search Grounding 联网检索成文 + 快模型
  （默认 `gemini-3.8-flash`）结构化提取为 JSON；每条结论带来源、
  区分事实/推断/未知；报告附 token 用量与估算成本
  （Grounding 与 JSON 结构化输出不能同一次调用，故分两步，见 `lib/research.ts` 注释）
- ✅ 订阅与报告存档：当前用 localStorage，后续换 Neon Postgres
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

### 配置深度研究（M2）

深度研究需要 Gemini API key。未配置时探索页会明确提示「尚未启用」，不会生成任何数据。

1. 在 [Google AI Studio](https://aistudio.google.com/apikey) 申请 API key
2. 复制 `.env.example` 为 `.env.local`，填入 `GEMINI_API_KEY=你的key`
   （可选：`GEMINI_DEEP_MODEL` / `GEMINI_FAST_MODEL` 覆盖模型；
   `SEC_USER_AGENT` 填你的联系邮箱，SEC 合规要求）
3. 重启 `npm run dev`，去探索页输入代码即可

单次深度研究估算成本约 $0.1–1.4（取决于检索量），报告页会显示实际 token 用量与估算花费。

生产构建：

```bash
npm run build
npm run start
```

## 数据纪律

- 财务数字只来自结构化数据源（SEC EDGAR 等），LLM 只做解读，禁止编造数字
- 每条结论带来源；区分事实、推断与未知；查不到就写「待深度研究」
- 密钥永不进仓库：本地用 `.env.local`（已被 .gitignore 排除），线上用 GCP Secret Manager

## 部署到 Vercel

1. 用 GitHub 账号登录 [vercel.com](https://vercel.com)，Import 本仓库（框架自动识别 Next.js，无需改配置）。
2. 在项目 Settings → Environment Variables 填两个变量（Production）：
   - `GEMINI_API_KEY`：深度研究用，和本地 `.env.local` 同一个 key。
   - `APP_PASSWORD`：全站访问密码，务必用长随机密码；不填则无登录保护，任何人打开网址都能消耗 Gemini 额度。
3. Deploy，得到 `*.vercel.app` 网址；之后每次 push 到 main 自动重新部署。
4. 建议在 Google AI Studio 给该 key 设月度花费上限，防意外刷爆。
5. 选股筛选快照由 GitHub Actions 每周一自动刷新并提交（`.github/workflows/refresh-screen.yml`），也可手动触发。

注意：订阅与报告存在浏览器 localStorage，部署后各设备数据不互通；跨设备同步需接数据库（后续里程碑）。
