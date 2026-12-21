"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";

interface StockInfoData {
  status: string;
  exchange: string | null;
  sector: string | null;
  industry: string | null;
  price: number | null;
  changePct: number | null;
  volume: number | null;
  week52: string | null;
  marketCap: number | null;
  snapshotAsOf: string | null;
  pe: number | null;
  evToFcf: number | null;
  evToFcfInclLeases: number | null;
  revenueTtm: number | null;
  revenueGrowth: number | null;
  operatingMargin: number | null;
  fcfMargin: number | null;
  roic: number | null;
  debtToEquity: number | null;
  interestCoverage: number | null;
  dcf: { valuePerShare: number; mosPrice: number; priceToValue: number; belowValue: boolean; belowMos: boolean; growthY1to5: number } | null;
}

function money(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return "—";
  const abs = Math.abs(v);
  if (abs >= 1e12) return `$${(v / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  return `$${v.toLocaleString()}`;
}

function pct(v: number | null): string {
  return v === null || !Number.isFinite(v) ? "—" : `${(v * 100).toFixed(1)}%`;
}

function ratio(v: number | null): string {
  return v === null || !Number.isFinite(v) ? "—" : v.toFixed(2);
}

/** 股票基础信息卡（市值/PE/52周等），数据来自 /api/stock-info */
export default function StockInfo({ ticker }: { ticker: string }) {
  const { t } = useI18n();
  const [info, setInfo] = useState<StockInfoData | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/stock-info?ticker=${encodeURIComponent(ticker)}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && data?.status === "ok") setInfo(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [ticker]);

  if (!info) return null;

  const change =
    info.changePct === null
      ? ""
      : ` (${info.changePct >= 0 ? "+" : ""}${info.changePct.toFixed(2)}%)`;
  const items: [string, string][] = [
    [t.infoPrice, info.price === null ? "—" : `$${info.price.toFixed(2)}${change}`],
    [t.infoMarketCap, money(info.marketCap)],
    [t.infoPE, ratio(info.pe)],
    [t.infoEvFcf, ratio(info.evToFcf)],
    [t.infoEvFcfLeases, ratio(info.evToFcfInclLeases)],
    [t.info52w, info.week52 ?? "—"],
    [t.infoVolume, info.volume === null ? "—" : info.volume.toLocaleString()],
    [t.infoRevenue, money(info.revenueTtm)],
    [t.infoRevGrowth, pct(info.revenueGrowth)],
    [t.infoOpMargin, pct(info.operatingMargin)],
    [t.infoFcfMargin, pct(info.fcfMargin)],
    [t.infoRoic, pct(info.roic)],
    [t.infoDE, ratio(info.debtToEquity)],
    [t.infoInterestCoverage, ratio(info.interestCoverage)],
    ["DCF估值 (Garden Stage)", info.dcf ? `$${info.dcf.valuePerShare.toFixed(2)}` : "—"],
    ["安全边际价 (估值70%)", info.dcf ? `$${info.dcf.mosPrice.toFixed(2)}` : "—"],
    ["现价/估值", info.dcf ? `${info.dcf.priceToValue.toFixed(2)}x${info.dcf.belowMos ? " · 低于70% ✓" : info.dcf.belowValue ? " · 低于估值 ✓" : ""}` : "—"],
    [
      t.infoSector,
      [info.sector, info.industry].filter(Boolean).join(" / ") || "—",
    ],
  ];

  return (
    <section className="card stock-info-card">
      <h2>{t.stockInfo}</h2>
      <div className="metrics">
        {items.map(([label, value]) => (
          <div className="metric" key={label}>
            <div className="metric-label">{label}</div>
            <div className="metric-value">{value}</div>
          </div>
        ))}
      </div>
      <p className="source-note">
        {t.infoSnapshotNote} {info.snapshotAsOf ?? "—"}
        {info.exchange ? ` · ${info.exchange}` : ""}
      </p>
    </section>
  );
}
