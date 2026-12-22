"use client";

/**
 * 选股筛选页：读 scripts/build_screen.py 生成的快照
 * （public/screen-snapshot.json，SEC EDGAR 基本面 TTM + 市值），
 * 客户端按阈值过滤。默认条件 = Haofeng 的质量价值筛选：
 * FCF>0、EV/FCF<20、利息覆盖>5、D/E<1、ROIC>20%、
 * 营业利润率>10%、营收增速>10%。
 * 标记（感兴趣/不感兴趣）存 localStorage，后续候选池在此基础上做。
 */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import {
  getUserCode,
  loadSubscriptions,
  pullSubscriptions,
  pushSubscriptions,
  saveSubscriptions,
} from "@/lib/subscriptions";
import { triageTier } from "@/lib/triage";
import { gardenStageDcf } from "@/lib/dcf";

interface ScreenRow {
  ticker: string;
  name: string;
  sector: string;
  industry: string;
  price: number;
  marketCap: number;
  enterpriseValue: number | null;
  evToFcf: number | null;
  evToFcfInclLeases: number | null;
  pe: number | null;
  periodEnd: string | null;
  revenueGrowth: number | null;
  operatingMargin: number;
  fcfTtm: number;
  fcfAfterSbcTtm: number | null;
  fcfMargin: number;
  interestCoverage: number | null;
  debtToEquity: number | null;
  roic: number | null;
  excludedFinancial: boolean;
}

interface Snapshot {
  generatedAt: string;
  asOf: string;
  rowCount: number;
  methodology: string;
  rows: ScreenRow[];
}


// 2026-12-21 Haofeng 要求调松参数扩围：原 EV/FCF<20、ROIC>20%、增速>10%、
// 利润率>10%、D/E<1、利息覆盖>5 → 下方宽松版（命中约 38 → 101 只）
const DEFAULTS = {
  marketCapMaxB: 10,
  evFcfMax: 25,
  roicMin: 15,
  revGrowthMin: 5,
  opMarginMin: 8,
  debtEquityMax: 1.5,
  interestCovMin: 3,
  fcfPositive: true,
};

type SortKey = "triage" | "priceToValue" | "evToFcf" | "roic" | "revenueGrowth" | "marketCap" | "operatingMargin";

function pct(v: number | null): string {
  return v === null ? "—" : `${(v * 100).toFixed(1)}%`;
}
function num(v: number | null, digits = 1): string {
  return v === null ? "—" : v.toFixed(digits);
}
function money(v: number): string {
  if (Math.abs(v) >= 1e12) return `$${(v / 1e12).toFixed(2)}T`;
  if (Math.abs(v) >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (Math.abs(v) >= 1e6) return `$${(v / 1e6).toFixed(0)}M`;
  return `$${v.toFixed(0)}`;
}

export default function ScreenPage() {
  const { lang, t } = useI18n();
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const [filters, setFilters] = useState(DEFAULTS);
  const [showFinancial, setShowFinancial] = useState(false);
  const [subscribed, setSubscribed] = useState<string[]>([]);
  const [sortKey, setSortKey] = useState<SortKey>("triage");
  const [newEntrants, setNewEntrants] = useState<string[]>([]);
  const [batchState, setBatchState] = useState<string | null>(null);
  const [expandedDcf, setExpandedDcf] = useState<string | null>(null);

  // 云端同步完成前发生的订阅切换先记下，同步回来后叠加到云端列表上，
  // 避免本机旧列表直接推送、覆盖其他设备上的订阅
  const pendingToggles = useRef<{ ticker: string; subscribed: boolean }[]>(
    [],
  );
  const syncedRef = useRef(false);

  useEffect(() => {
    fetch("/screen-snapshot.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("bad"))))
      .then((data: Snapshot) => setSnapshot(data))
      .catch(() => setFailed(true));
    setSubscribed(loadSubscriptions());
    const code = getUserCode();
    pullSubscriptions(code).then((remote) => {
      if (remote === undefined) return; // 拉取失败：不推送，避免覆盖云端
      syncedRef.current = true;
      if (remote) {
        let next = remote;
        for (const p of pendingToggles.current) {
          next = p.subscribed
            ? next.includes(p.ticker)
              ? next
              : [...next, p.ticker]
            : next.filter((x) => x !== p.ticker);
        }
        pendingToggles.current = [];
        setSubscribed(next);
        saveSubscriptions(next);
        pushSubscriptions(code, next);
      } else {
        // 云端还没有这个用户码的存档，把本机列表推上去建档
        pushSubscriptions(code, loadSubscriptions());
      }
    });
  }, []);

  function toggleSubscribe(ticker: string) {
    setSubscribed((prev) => {
      const nowSubscribed = !prev.includes(ticker);
      const next = nowSubscribed
        ? [...prev, ticker]
        : prev.filter((x) => x !== ticker);
      saveSubscriptions(next);
      if (syncedRef.current) {
        pushSubscriptions(getUserCode(), next);
      } else {
        pendingToggles.current.push({ ticker, subscribed: nowSubscribed });
      }
      return next;
    });
  }

  const hits = useMemo(() => {
    if (!snapshot) return [];
    const f = filters;
    const rows = snapshot.rows.filter((r) => {
      if (!showFinancial && r.excludedFinancial) return false;
      if (f.fcfPositive && r.fcfTtm <= 0) return false;
      if (f.marketCapMaxB > 0 && r.marketCap >= f.marketCapMaxB * 1e9)
        return false;
      if (r.evToFcf === null || r.evToFcf >= f.evFcfMax) return false;
      if (r.roic === null || r.roic * 100 <= f.roicMin) return false;
      if (r.revenueGrowth === null || r.revenueGrowth * 100 <= f.revGrowthMin)
        return false;
      if (r.operatingMargin * 100 <= f.opMarginMin) return false;
      if (r.debtToEquity === null || r.debtToEquity >= f.debtEquityMax)
        return false;
      if (r.interestCoverage !== null && r.interestCoverage <= f.interestCovMin)
        return false;
      return true;
    });
    if (sortKey === "triage") {
      rows.sort((a, b) => {
        const ta = triageTier(a, lang);
        const tb = triageTier(b, lang);
        return (
          ta.tier.localeCompare(tb.tier) ||
          tb.score - ta.score ||
          (a.evToFcf ?? Infinity) - (b.evToFcf ?? Infinity)
        );
      });
    } else if (sortKey === "priceToValue") {
      rows.sort(
        (a, b) =>
          (gardenStageDcf(a)?.priceToValue ?? Infinity) -
          (gardenStageDcf(b)?.priceToValue ?? Infinity),
      );
    } else {
      const dir = sortKey === "evToFcf" ? 1 : -1;
      rows.sort((a, b) => {
        const av = a[sortKey] ?? (dir === 1 ? Infinity : -Infinity);
        const bv = b[sortKey] ?? (dir === 1 ? Infinity : -Infinity);
        return (av - bv) * dir;
      });
    }
    return rows;
  }, [snapshot, filters, showFinancial, sortKey, lang]);

  // 新入选：用默认条件算本期命中，与数据库上一期名单对比
  useEffect(() => {
    if (!snapshot) return;
    const f = DEFAULTS;
    const tickers = snapshot.rows
      .filter(
        (r) =>
          !r.excludedFinancial &&
          r.fcfTtm > 0 &&
          r.marketCap < f.marketCapMaxB * 1e9 &&
          r.evToFcf !== null &&
          r.evToFcf < f.evFcfMax &&
          r.roic !== null &&
          r.roic * 100 > f.roicMin &&
          r.revenueGrowth !== null &&
          r.revenueGrowth * 100 > f.revGrowthMin &&
          r.operatingMargin * 100 > f.opMarginMin &&
          r.debtToEquity !== null &&
          r.debtToEquity < f.debtEquityMax &&
          (r.interestCoverage === null ||
            r.interestCoverage > f.interestCovMin),
      )
      .map((r) => r.ticker);
    fetch("/api/screen-hits", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ asOf: snapshot.asOf, tickers }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data?.status === "ok") setNewEntrants(data.newEntrants ?? []);
      })
      .catch(() => {});
  }, [snapshot]);

  async function batchGenerateNew() {
    const cost = (newEntrants.length * 0.36).toFixed(2);
    if (!window.confirm(t.batchConfirm(newEntrants.length, cost))) return;
    let done = 0;
    setBatchState(t.batchRunning(0, newEntrants.length));
    const queue = [...newEntrants];
    async function worker() {
      while (queue.length > 0) {
        const ticker = queue.shift()!;
        try {
          await fetch("/api/research", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ticker }),
          });
        } catch {
          /* 单只失败不阻断批量 */
        }
        done += 1;
        setBatchState(t.batchRunning(done, newEntrants.length));
      }
    }
    await Promise.all([worker(), worker()]);
    setBatchState(t.batchDone);
  }

  function numField(
    label: string,
    key: keyof typeof DEFAULTS,
    step: string,
  ) {
    return (
      <label className="screen-filter">
        <span>{label}</span>
        <input
          type="number"
          step={step}
          value={filters[key] as number}
          onChange={(e) =>
            setFilters((prev) => ({
              ...prev,
              [key]: Number(e.target.value),
            }))
          }
        />
      </label>
    );
  }

  function sortHeader(label: string, key: SortKey) {
    return (
      <th>
        <button
          type="button"
          className="screen-sort"
          onClick={() => setSortKey(key)}
          aria-pressed={sortKey === key}
        >
          {label}
          {sortKey === key ? " ↓" : ""}
        </button>
      </th>
    );
  }

  return (
    <main className="page">
      <h1>{t.screenTitle}</h1>
      <p className="subtitle">{t.screenSubtitle}</p>
      {snapshot && (
        <p className="health-reason">
          {t.screenAsOf(snapshot.asOf, snapshot.rowCount)} ·{" "}
          <strong>{t.screenHits(hits.length)}</strong>
        </p>
      )}

      <p className="health-reason">
        <strong>{t.tierLegend}</strong>
      </p>
      <div className="tier-legend">
        <div className="tier-legend-item tier-a">
          <strong>A</strong>
          {t.tierA}
        </div>
        <div className="tier-legend-item tier-b">
          <strong>B</strong>
          {t.tierB}
        </div>
        <div className="tier-legend-item tier-c">
          <strong>C</strong>
          {t.tierC}
        </div>
        <div className="tier-legend-item tier-d">
          <strong>D</strong>
          {t.tierD}
        </div>
      </div>
      {newEntrants.length > 0 && (
        <div className="queued" role="status">
          <strong>{t.newEntrantsTitle(newEntrants.length)}</strong>
          {newEntrants.join("、")}{" "}
          <button type="button" className="btn" onClick={batchGenerateNew}>
            {t.batchGenerate(
              newEntrants.length,
              (newEntrants.length * 0.36).toFixed(2),
            )}
          </button>
          {batchState && <span> {batchState}</span>}
        </div>
      )}

      <div className="card screen-filters">
        {numField(t.filterMarketCapMax, "marketCapMaxB", "1")}
        {numField(t.filterEvFcfMax, "evFcfMax", "1")}
        {numField(t.filterRoicMin, "roicMin", "1")}
        {numField(t.filterRevGrowthMin, "revGrowthMin", "1")}
        {numField(t.filterOpMarginMin, "opMarginMin", "1")}
        {numField(t.filterDebtEquityMax, "debtEquityMax", "0.1")}
        {numField(t.filterInterestCovMin, "interestCovMin", "1")}
        <label className="screen-filter screen-check">
          <input
            type="checkbox"
            checked={filters.fcfPositive}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, fcfPositive: e.target.checked }))
            }
          />
          <span>{t.filterFcfPositive}</span>
        </label>
        <label className="screen-filter screen-check">
          <input
            type="checkbox"
            checked={showFinancial}
            onChange={(e) => setShowFinancial(e.target.checked)}
          />
          <span>{t.screenShowFinancial}</span>
        </label>
        <button
          type="button"
          className="btn"
          onClick={() => setFilters(DEFAULTS)}
        >
          {t.screenReset}
        </button>
      </div>

      {!snapshot && !failed && <p className="subtitle">{t.screenLoading}</p>}
      {failed && (
        <p className="alert" role="alert">
          {t.screenLoadFailed}
        </p>
      )}

      {snapshot && (
        <>
          <div className="table-wrap">
            <table className="report-table screen-table">
              <thead>
                <tr>
                  {sortHeader(t.colTriage, "triage")}
                  <th>{t.colTicker}</th>
                  <th>{t.colCompany}</th>
                  <th>{t.colPrice}</th>
                  {sortHeader(t.colMarketCap, "marketCap")}
                  {sortHeader(t.colEvFcf, "evToFcf")}
                  <th>{t.colEvFcfLeases}</th>
                  {sortHeader(t.colRoic, "roic")}
                  {sortHeader(t.colRevGrowth, "revenueGrowth")}
                  {sortHeader(t.colOpMargin, "operatingMargin")}
                  <th>{t.colDebtEquity}</th>
                  <th>{t.colInterestCov}</th>
                  <th>{t.colFcfMargin}</th>
                  <th>{t.colPe}</th>
                  {sortHeader(t.colDcf, "priceToValue")}
                  <th>{t.colMos}</th>
                  <th>{t.colPriceToValue}</th>
                  <th>{t.colActions}</th>
                </tr>
              </thead>
              <tbody>
                {hits.map((r, idx) => {
                  const tri = triageTier(r, lang);
                  const prevTier =
                    idx > 0 ? triageTier(hits[idx - 1], lang).tier : null;
                  const showGroup =
                    sortKey === "triage" && tri.tier !== prevTier;
                  const tierLabel =
                    tri.tier === "A"
                      ? t.tierA
                      : tri.tier === "B"
                        ? t.tierB
                        : tri.tier === "C"
                          ? t.tierC
                          : t.tierD;
                  return (
                    <Fragment key={r.ticker}>
                      {showGroup && (
                        <tr key={`group-${tri.tier}`} className="tier-group-row">
                          <td colSpan={18}>
                            <span
                              className={`tier-pill tier-pill-${tri.tier.toLowerCase()}`}
                            >
                              {tri.tier}
                            </span>{" "}
                            {tierLabel}
                          </td>
                        </tr>
                      )}
                  <tr
                    key={r.ticker}
                    onClick={(e) => {
                      if (
                        (e.target as HTMLElement).closest(
                          "button, a, input, select, textarea",
                        )
                      )
                        return;
                      router.push(`/explore?ticker=${r.ticker}`);
                    }}
                    className={
                      subscribed.includes(r.ticker)
                        ? "screen-row-clickable screen-interested"
                        : "screen-row-clickable"
                    }
                  >
                    <td title={tri.flags.join("；") || undefined}>
                      <span
                        className={`tier-pill tier-pill-${tri.tier.toLowerCase()}`}
                      >
                        {tri.tier}
                      </span>{" "}
                      {tri.score}
                      {tri.flags.length > 0 && (
                        <div className="screen-industry">
                          {tri.flags[0]}
                          {tri.flags.length > 1
                            ? ` +${tri.flags.length - 1}`
                            : ""}
                        </div>
                      )}
                    </td>
                    <td>
                      {r.ticker}
                      {newEntrants.includes(r.ticker) && (
                        <span className="new-entrant-badge">
                          {t.newEntrant}
                        </span>
                      )}
                    </td>
                    <td>
                      <div>{r.name}</div>
                      <div className="screen-industry">{r.industry}</div>
                    </td>
                    <td>${r.price.toFixed(2)}</td>
                    <td>{money(r.marketCap)}</td>
                    <td>{num(r.evToFcf)}</td>
                    <td>{num(r.evToFcfInclLeases)}</td>
                    <td>{pct(r.roic)}</td>
                    <td>{pct(r.revenueGrowth)}</td>
                    <td>{pct(r.operatingMargin)}</td>
                    <td>{num(r.debtToEquity, 2)}</td>
                    <td>{num(r.interestCoverage)}</td>
                    <td>{pct(r.fcfMargin)}</td>
                    <td>{num(r.pe)}</td>
                    {(() => {
                      const dcf = gardenStageDcf(r);
                      if (!dcf) return (<><td>—</td><td>—</td><td>—</td></>);
                      return (
                        <>
                          <td><button type="button" className="dcf-toggle" title="展开估值表" onClick={() => setExpandedDcf(expandedDcf === r.ticker ? null : r.ticker)}>${dcf.valuePerShare.toFixed(2)} {expandedDcf === r.ticker ? "▾" : "▸"}</button></td>
                          <td>${dcf.mosPrice.toFixed(2)}</td>
                          <td>
                            {dcf.priceToValue.toFixed(2)}x{" "}
                            {dcf.belowMos ? (
                              <span className="badge badge-good">{t.belowMos}</span>
                            ) : dcf.belowValue ? (
                              <span className="badge">{t.belowValue}</span>
                            ) : null}
                          </td>
                        </>
                      );
                    })()}
                    <td>
                      <div className="screen-actions">
                        <Link
                          className="btn screen-btn"
                          href={`/explore?ticker=${r.ticker}`}
                        >
                          {t.actResearch}
                        </Link>
                        <button
                          type="button"
                          className="btn screen-btn"
                          aria-pressed={subscribed.includes(r.ticker)}
                          onClick={() => toggleSubscribe(r.ticker)}
                        >
                          {subscribed.includes(r.ticker)
                            ? t.unsubscribe
                            : t.subscribe}
                        </button>
                      </div>
                    </td>
                  </tr>
                  {expandedDcf === r.ticker && (() => {
                    const dcf = gardenStageDcf(r);
                    if (!dcf) return null;
                    const m = (v: number) => `$${(v / 1e6).toFixed(1)}M`;
                    return (
                      <tr className="dcf-sheet-row">
                        <td colSpan={18}>
                          <div className="dcf-sheet">
                            <strong>{r.ticker} Garden Stage DCF 估值表</strong>
                            <span>起跳 FCF（TTM，扣SBC优先）{m(dcf.baseFcf)} · 前5年增速 {(dcf.growthY1to5*100).toFixed(1)}% · 后5年 {(dcf.growthY1to5*50).toFixed(1)}% · WACC {(dcf.wacc*100).toFixed(1)}%（按风险调整）· 永续 {(dcf.gPerp*100).toFixed(0)}%</span>
                            <div className="table-wrap">
                              <table className="report-table dcf-table">
                                <thead><tr><th>项目</th>{dcf.projection.map((x) => <th key={x.year}>Year {x.year}</th>)}</tr></thead>
                                <tbody>
                                  <tr><td>预测 FCF</td>{dcf.projection.map((x) => <td key={x.year}>{m(x.fcf)}</td>)}</tr>
                                  <tr><td>折现因子</td>{dcf.projection.map((x) => <td key={x.year}>{x.discountFactor.toFixed(4)}</td>)}</tr>
                                  <tr><td>FCF 现值</td>{dcf.projection.map((x) => <td key={x.year}>{m(x.pv)}</td>)}</tr>
                                </tbody>
                              </table>
                            </div>
                            <div className="dcf-summary">
                              <span>10年FCF现值 {m(dcf.pvFcf10y)}</span>
                              <span>永续终值现值 {m(dcf.pvTerminal)}（占 {Math.round(dcf.pvTerminal/dcf.enterpriseValueDcf*100)}%）</span>
                              <span>企业价值 {m(dcf.enterpriseValueDcf)}</span>
                              <span>净债务 {m(dcf.netDebt)}</span>
                              <span>股权价值 {m(dcf.equityValue)}</span>
                              <span>股本 {(dcf.shares/1e6).toFixed(1)}M</span>
                              <span><strong>每股估值 ${dcf.valuePerShare.toFixed(2)}</strong></span>
                              <span><strong>安全边际价 ${dcf.mosPrice.toFixed(2)}</strong></span>
                              <span>现价 ${r.price.toFixed(2)}（{dcf.priceToValue.toFixed(2)}x）</span>
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })()}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="health-reason">
            <strong>{t.screenMethodology}：</strong>
            {snapshot.methodology}
          </p>
        </>
      )}
    </main>
  );
}
