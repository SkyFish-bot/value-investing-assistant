"use client";
/** 独立估值页：按 Haofeng 的 Garden Stage DCF 模版四段结构呈现。 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { gardenStageDcf, type DcfInput } from "@/lib/dcf";

interface Row extends DcfInput {
  ticker: string; name: string; sector: string; industry: string;
  revenueTtm: number; revenueGrowth: number | null; operatingMargin: number;
  fcfMargin: number; pe: number | null; evToFcf: number | null; periodEnd: string;
}
const m = (v: number) => `$${(v / 1e6).toLocaleString("en-US", { maximumFractionDigits: 1 })}M`;
const pct = (v: number | null | undefined) => (v == null ? "—" : `${(v * 100).toFixed(1)}%`);

export default function ValuationPage() {
  const { ticker } = useParams<{ ticker: string }>();
  const [row, setRow] = useState<Row | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetch("/screen-snapshot.json").then((r) => r.json()).then((d) => {
      const found = d.rows.find((x: Row) => x.ticker === ticker.toUpperCase());
      if (found) setRow(found); else setFailed(true);
    }).catch(() => setFailed(true));
  }, [ticker]);
  if (failed) return <main className="page"><p className="alert">未找到 {ticker} 的筛选数据。</p></main>;
  if (!row) return <main className="page"><p className="subtitle">加载中…</p></main>;
  const dcf = gardenStageDcf(row);
  if (!dcf) return <main className="page"><p className="alert">{row.ticker} FCF 不为正，DCF 不适用。</p></main>;
  const cashMinusDebt = -dcf.netDebt;
  return (
    <main className="page valuation-page">
      <Link href="/screen" className="back-link">← 返回选股筛选</Link>
      <h1 className="page-title">{row.ticker}（{row.name}）DCF 估值</h1>
      <p className="page-subtitle">Garden Stage 标准 · {row.sector} / {row.industry} · 数据截至 {row.periodEnd}（TTM）</p>
      <div className="valuation-hero card">
        <div><span>每股内在价值</span><strong>${dcf.valuePerShare.toFixed(2)}</strong></div>
        <div><span>安全边际价（70%）</span><strong>${dcf.mosPrice.toFixed(2)}</strong></div>
        <div><span>当前股价</span><strong>${row.price.toFixed(2)}</strong></div>
        <div><span>现价 / 估值</span><strong>{dcf.priceToValue.toFixed(2)}x</strong>
          {dcf.belowMos ? <em className="badge badge-good">低于70%</em> : dcf.belowValue ? <em className="badge">低于估值</em> : <em className="badge">高于估值</em>}
        </div>
      </div>

      <section className="card valuation-section">
        <h2>一、原始数据校验区（TTM）</h2>
        <table className="valuation-table"><tbody>
          <tr><td>营业收入</td><td>{m(row.revenueTtm)}</td><td>营收增速</td><td>{pct(row.revenueGrowth)}</td></tr>
          <tr><td>自由现金流 FCF</td><td>{m(row.fcfTtm)}</td><td>FCF 利润率</td><td>{pct(row.fcfMargin)}</td></tr>
          <tr><td>FCF（扣 SBC）</td><td>{row.fcfAfterSbcTtm ? m(row.fcfAfterSbcTtm) : "—"}</td><td>营业利润率</td><td>{pct(row.operatingMargin)}</td></tr>
          <tr><td>市值</td><td>{m(row.marketCap)}</td><td>EV / FCF</td><td>{row.evToFcf?.toFixed(1) ?? "—"}x</td></tr>
        </tbody></table>
      </section>

      <section className="card valuation-section">
        <h2>二、核心估值假设区</h2>
        <table className="valuation-table"><tbody>
          <tr><td>起跳基数（TTM FCF，扣 SBC 优先）</td><td>{m(dcf.baseFcf)}</td></tr>
          <tr><td>折现率 WACC（按个股风险调整）</td><td>{pct(dcf.wacc)}</td></tr>
          <tr><td>未来 1–5 年 FCF 增速</td><td>{pct(dcf.growthY1to5)}</td></tr>
          <tr><td>未来 6–10 年 FCF 增速</td><td>{pct(dcf.growthY1to5 / 2)}</td></tr>
          <tr><td>永续增长率</td><td>{pct(dcf.gPerp)}</td></tr>
          <tr><td>安全边际率</td><td>30%</td></tr>
        </tbody></table>
      </section>

      <section className="card valuation-section">
        <h2>三、未来 10 年 FCF 投影与折现</h2>
        <table className="valuation-table valuation-projection">
          <thead><tr><th>预测年度</th><th>预测 FCF</th><th>折现因子</th><th>FCF 现值</th></tr></thead>
          <tbody>
            {dcf.projection.map((x) => (
              <tr key={x.year}><td>Year {x.year}</td><td>{m(x.fcf)}</td><td>{x.discountFactor.toFixed(4)}</td><td>{m(x.pv)}</td></tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card valuation-section">
        <h2>四、内在价值综合推导结果</h2>
        <table className="valuation-table"><tbody>
          <tr><td>1. 前 10 年 FCF 现值之和</td><td>{m(dcf.pvFcf10y)}</td></tr>
          <tr><td>2. 永续终值现值（占企业价值 {Math.round(dcf.pvTerminal / dcf.enterpriseValueDcf * 100)}%）</td><td>{m(dcf.pvTerminal)}</td></tr>
          <tr><td>3. 企业总价值</td><td>{m(dcf.enterpriseValueDcf)}</td></tr>
          <tr><td>{cashMinusDebt >= 0 ? "加：净现金（现金 − 债务）" : "减：净债务（债务 − 现金）"}</td><td>{m(Math.abs(cashMinusDebt))}</td></tr>
          <tr><td>4. 股东权益总价值</td><td>{m(dcf.equityValue)}</td></tr>
          <tr><td>5. 总股本</td><td>{(dcf.shares / 1e6).toFixed(1)}M 股</td></tr>
          <tr className="valuation-total"><td>6. 每股内在价值</td><td>${dcf.valuePerShare.toFixed(2)}</td></tr>
          <tr className="valuation-total"><td>7. 安全边际买入目标价</td><td>${dcf.mosPrice.toFixed(2)}</td></tr>
          <tr><td>8. 当前市场股价</td><td>${row.price.toFixed(2)}（{dcf.priceToValue.toFixed(2)}x 估值）</td></tr>
        </tbody></table>
        <p className="source-note">估值是阅读顺序信号，不是买卖建议；周期股已做基数八折、增速与永续下调处理，仍须结合分诊等级与报告判断。</p>
      </section>
    </main>
  );
}
