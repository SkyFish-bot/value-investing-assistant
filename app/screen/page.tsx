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
import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { loadSubscriptions } from "@/lib/subscriptions";
import { triageScore } from "@/lib/triage";

interface ScreenRow {
  ticker: string;
  name: string;
  sector: string;
  industry: string;
  price: number;
  marketCap: number;
  evToFcf: number | null;
  evToFcfInclLeases: number | null;
  pe: number | null;
  periodEnd: string | null;
  revenueGrowth: number | null;
  operatingMargin: number;
  fcfTtm: number;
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

type Mark = "interested" | "passed";
const MARKS_KEY = "via:screen-marks:v1";

const DEFAULTS = {
  marketCapMaxB: 10,
  evFcfMax: 20,
  roicMin: 20,
  revGrowthMin: 10,
  opMarginMin: 10,
  debtEquityMax: 1,
  interestCovMin: 5,
  fcfPositive: true,
};

type SortKey = "triage" | "evToFcf" | "roic" | "revenueGrowth" | "marketCap" | "operatingMargin";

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
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const [filters, setFilters] = useState(DEFAULTS);
  const [showFinancial, setShowFinancial] = useState(false);
  const [hidePassed, setHidePassed] = useState(true);
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [subscribed, setSubscribed] = useState<string[]>([]);
  const [sortKey, setSortKey] = useState<SortKey>("triage");

  useEffect(() => {
    fetch("/screen-snapshot.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("bad"))))
      .then((data: Snapshot) => setSnapshot(data))
      .catch(() => setFailed(true));
    try {
      const raw = window.localStorage.getItem(MARKS_KEY);
      if (raw) setMarks(JSON.parse(raw) as Record<string, Mark>);
    } catch {
      /* 忽略 */
    }
    setSubscribed(loadSubscriptions());
  }, []);

  function setMark(ticker: string, mark: Mark) {
    setMarks((prev) => {
      const next = { ...prev };
      if (next[ticker] === mark) delete next[ticker];
      else next[ticker] = mark;
      try {
        window.localStorage.setItem(MARKS_KEY, JSON.stringify(next));
      } catch {
        /* 忽略 */
      }
      return next;
    });
  }

  const hits = useMemo(() => {
    if (!snapshot) return [];
    const f = filters;
    const rows = snapshot.rows.filter((r) => {
      if (!showFinancial && r.excludedFinancial) return false;
      if (hidePassed && marks[r.ticker] === "passed") return false;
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
      rows.sort(
        (a, b) =>
          triageScore(b, lang).score - triageScore(a, lang).score ||
          (a.evToFcf ?? Infinity) - (b.evToFcf ?? Infinity),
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
  }, [snapshot, filters, showFinancial, hidePassed, marks, sortKey, lang]);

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
        <label className="screen-filter screen-check">
          <input
            type="checkbox"
            checked={hidePassed}
            onChange={(e) => setHidePassed(e.target.checked)}
          />
          <span>{t.screenHidePassed}</span>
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
                  <th>{t.colActions}</th>
                </tr>
              </thead>
              <tbody>
                {hits.map((r) => (
                  <tr
                    key={r.ticker}
                    className={
                      marks[r.ticker] === "interested"
                        ? "screen-interested"
                        : undefined
                    }
                  >
                    <td title={triageScore(r, lang).flags.join("；") || undefined}>
                      <strong>{triageScore(r, lang).grade}</strong>{" "}
                      {triageScore(r, lang).score}
                      {triageScore(r, lang).flags.length > 0 && (
                        <div className="screen-industry">
                          {triageScore(r, lang).flags[0]}
                          {triageScore(r, lang).flags.length > 1
                            ? ` +${triageScore(r, lang).flags.length - 1}`
                            : ""}
                        </div>
                      )}
                    </td>
                    <td>{r.ticker}</td>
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
                    <td>
                      <div className="screen-actions">
                        {subscribed.includes(r.ticker) ? (
                          <span className="badge badge-neutral">
                            {t.actSubscribed}
                          </span>
                        ) : (
                          <Link
                            className="btn screen-btn"
                            href={`/explore?ticker=${r.ticker}`}
                          >
                            {t.actResearch}
                          </Link>
                        )}
                        <button
                          type="button"
                          className="btn screen-btn"
                          aria-pressed={marks[r.ticker] === "interested"}
                          onClick={() => setMark(r.ticker, "interested")}
                        >
                          {t.actInterested}
                        </button>
                        <button
                          type="button"
                          className="btn screen-btn"
                          aria-pressed={marks[r.ticker] === "passed"}
                          onClick={() => setMark(r.ticker, "passed")}
                        >
                          {t.actPass}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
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
