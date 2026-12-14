/**
 * 种子数据的英文展示文案（overlay）：按 ticker 覆盖 lib/data.ts 的中文文案。
 * 数字与口径与中文版一致，只翻译展示文字；缺失字段回落中文。
 */

import type { Stock } from "./data";
import type { Lang } from "./i18n";

interface StockEn {
  oneLiner: string;
  healthReason: string;
  latestChange?: { date: string; text: string; dimension: string };
  keyMetrics: { label: string; value: string }[];
  /** 与中文 thesis 数组同序的英文正文；标题由 i18n.sectionTitle 翻译 */
  thesisBodies: string[];
}

const PENDING_EN = "Pending deep research";

const EN: Record<string, StockEn> = {
  PACS: {
    oneLiner:
      "Post-acute / skilled nursing facility (SNF) operator: buys underperforming long-term care facilities and converts them into high-acuity short-term rehab centers.",
    healthReason:
      "Strong operating metrics, but the internal-control material weakness is not yet remediated — governance needs watching.",
    latestChange: {
      date: "Checked 2026-12-13",
      text: "Material weakness remediation in progress, expected to close by end of 2026; stock-based compensation surged.",
      dimension: "Management & integrity",
    },
    keyMetrics: [
      { label: "Footprint", value: "355 facilities, 20 states" },
      { label: "Q3 2026 revenue", value: "$1.50B" },
      { label: "Occupancy", value: "90.2% (industry avg 80.2%)" },
      { label: "Mature-facility occupancy", value: "93.1%" },
      { label: "CMS quality stars", value: "78.9% of facilities at 4–5 stars" },
      { label: "California concentration", value: "42% of beds" },
    ],
    thesisBodies: [
      PENDING_EN,
      PENDING_EN,
      "Operates skilled nursing facilities (SNFs). The playbook: acquire underperforming long-term care facilities, convert them into high-acuity short-term rehab, and earn through occupancy and skilled-mix gains. 355 facilities across 20 states; Q3 2026 revenue $1.50B.",
      "Turnaround operating skill is the moat candidate: 90.2% occupancy vs an 80.2% industry average, 93.1% at mature facilities. Whether that is operating skill or site/acquisition selection — and whether the moat is widening — needs cohort data from deep research.",
      PENDING_EN,
      "Known watchpoints: material weakness remediation (expected closed by end of 2026) and surging stock-based compensation. Management consistency, capital-allocation history, and pay-vs-shareholder alignment — pending deep research.",
      "Leverage and maturity profile, cash-flow quality, ROIC — pending deep research (numbers come from SEC EDGAR structured data, never invented by the LLM).",
      "78.9% of facilities carry CMS quality ratings of 4–5 stars — one official customer-value signal. Facility-level stars, staffing, and deficiency trends (CMS Care Compare) arrive with the M4 industry collector.",
      "Unclosed material weakness; surging stock comp (dilution signal); 42% of beds in California concentrates single-state policy/reimbursement risk. Remaining red-flag items (related-party deals, auditor changes, debt walls) to be checked one by one in deep research.",
      "To be finalized with the user after deep research. Candidate anchors: material weakness not closed on time or recurring; sustained decline in mature occupancy / skilled mix; broad CMS star downgrades.",
    ],
  },
  NUTX: {
    oneLiner:
      "Physician-led micro-hospital / freestanding ER operator (28 facilities, 12 states), plus a population-health management business.",
    healthReason:
      "Visit volume grows but same-hospital revenue fell sharply; profits hinge on out-of-network billing and arbitration rules.",
    latestChange: {
      date: "Checked 2026-12-13",
      text: "Q3 2026 same-hospital revenue down 20.1% YoY; revenue declining, profit sustainability in question.",
      dimension: "Fundamentals",
    },
    keyMetrics: [
      { label: "Facilities", value: "28 facilities, 12 states" },
      { label: "Q3 2026 revenue", value: "$218M" },
      { label: "Q3 same-hospital revenue", value: "-20.1% YoY" },
      { label: "Profit core", value: "Out-of-network billing + No Surprises Act IDR arbitration" },
    ],
    thesisBodies: [
      PENDING_EN,
      PENDING_EN,
      "Physician-led micro-hospitals / freestanding ERs — 28 facilities in 12 states — plus population-health management. Q3 2026 revenue $218M. The profit core is out-of-network billing and No Surprises Act independent dispute resolution (IDR), not negotiated in-network rates.",
      "Site selection and the operating model may be advantages, but today's profit structure leans on arbitration rules — an external variable. That looks more like policy arbitrage than a moat. Deep research should split earnings into “operations” vs “arbitration.”",
      PENDING_EN,
      "Known watchpoint: related-party real-estate arrangements. Founder/leadership background, consistency, capital-allocation history — pending deep research.",
      "Volume up, Q3 same-hospital revenue down 20.1% YoY — price/volume divergence. Leverage, cash-flow quality, and receivables (arbitration collection cycle) to be verified from EDGAR in deep research.",
      "Patient experience at micro-hospitals (wait times, billing disputes) is the key first-hand signal. Google Places review themes and trends arrive with the M4 collector, with sample sizes labeled.",
      "Revenue declining, profit sustainability in question; the out-of-network model depends on IDR rules — high policy risk; related-party real estate needs a fairness check. Remaining red-flag items to be checked in deep research.",
      "To be finalized with the user after deep research. Candidate anchors: IDR rules tightened or collection rates falling; continued same-hospital revenue decline; receivables growing persistently faster than revenue.",
    ],
  },
  ENSG: {
    oneLiner:
      "Skilled nursing + senior living operator with a decentralized model, growing through acquire-and-turnaround.",
    healthReason:
      "Same-store occupancy and skilled mix both rising, CMS stars leading; the large acquisition is the near-term watchpoint.",
    latestChange: {
      date: "2026-12-09",
      text: "Announced a $1.06B acquisition of Cantex's 38 Texas facilities, expected to close 2027-03; post-close net debt/EBITDA ~1.2x.",
      dimension: "Fundamentals / Competitive matrix",
    },
    keyMetrics: [
      { label: "Footprint", value: "398+ facilities, 17–18 states" },
      { label: "Q3 2026 revenue", value: "$1.48B" },
      { label: "Same-store occupancy", value: "84.1%" },
      { label: "Skilled-mix revenue", value: "+10.7% YoY" },
      { label: "CMS quality stars", value: "80%+ of facilities at 4–5 stars" },
    ],
    thesisBodies: [
      PENDING_EN,
      PENDING_EN,
      "Skilled nursing (SNF) plus senior living, run decentrally; growth comes from continuously acquiring and turning around facilities. 398+ facilities across 17–18 states; Q3 2026 revenue $1.48B.",
      "Decentralized operating culture and acquire-and-turnaround skill are the moat candidates: 84.1% same-store occupancy, skilled-mix revenue +10.7% YoY, 80%+ of facilities at CMS 4–5 stars. Moat width and replicability to be verified in deep research.",
      PENDING_EN,
      "Capital allocation is the core watchpoint: the $1.06B Cantex Texas deal (38 facilities) announced 2026-12-09. Historical acquisition returns, consistency, pay structure — pending deep research.",
      "Cantex expected to close 2027-03 at ~1.2x post-close net debt/EBITDA. Maturity profile, cash-flow quality, and ROIC to be verified from EDGAR in deep research.",
      "80%+ of facilities carry CMS quality ratings of 4–5 stars. Facility-level stars, staffing, and deficiency trends (CMS Care Compare) arrive with the M4 industry collector.",
      "Large-deal integration and leverage are the near-term watchpoints ($1.06B Cantex). Remaining red-flag items (related-party deals, dilution, audit, debt walls) to be checked in deep research.",
      "To be finalized with the user after deep research. Candidate anchors: Cantex integration or leverage worse than expected; same-store occupancy / skilled mix rolling over; broad CMS star downgrades.",
    ],
  },
};

/** 按语言返回展示用 Stock（英文覆盖文案，结构不变） */
export function localizeStock(stock: Stock, lang: Lang): Stock {
  if (lang === "zh") return stock;
  const en = EN[stock.ticker];
  if (!en) {
    // 无英文版的占位股：通用文案英文化
    return {
      ...stock,
      oneLiner: "No thesis file yet — generated after deep research.",
      healthReason: "Not researched yet; no view.",
      thesis: stock.thesis.map((s) => ({ ...s, body: PENDING_EN })),
    };
  }
  return {
    ...stock,
    oneLiner: en.oneLiner,
    healthReason: en.healthReason,
    latestChange: stock.latestChange
      ? (en.latestChange ?? stock.latestChange)
      : null,
    keyMetrics: en.keyMetrics,
    thesis: stock.thesis.map((s, i) => ({
      ...s,
      body: en.thesisBodies[i] ?? s.body,
    })),
  };
}
