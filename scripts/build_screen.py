#!/usr/bin/env python3
"""
自建 EDGAR 选股筛选快照（v1 验证版）。

数据来源：
- 基本面：SEC EDGAR companyfacts bulk ZIP（官方、免费、每晚更新）
  https://www.sec.gov/Archives/edgar/daily-index/xbrl/companyfacts.zip
- 股票池：SEC company_tickers_exchange.json（NYSE / Nasdaq / CBOE / TXSE）
- 股价/市值/行业：Nasdaq 官网 screener 公开接口（临时方案，个人验证用；
  产品对外前应换成有授权的价格数据源，如 FMP / EODHD）

指标口径（页面上同步展示）：
- 流量指标全部 TTM：由离散季度拼出（现金流量表是年初至今累计，
  用同财年累计相减得到离散季度，再取最近 4 季求和）
- FCF = 经营现金流 - 资本支出（TTM）；另算扣股权激励的 FCF-SBC 供参考
- EV = 市值 + 总债务 + 经营/融资租赁负债 - 现金及短期投资
- Debt/Equity = 总债务（不含租赁）/ 股东权益（含少数股东权益优先）
- Interest Coverage = 营业利润 TTM / 利息支出 TTM
- ROIC = NOPAT / 平均投入资本；NOPAT = 营业利润 × (1-实际税率，钳制 0-35%)；
  投入资本 = 总债务 + 租赁 + 股东权益 - 现金及短期投资，取最新与一年前均值
- Revenue Growth = TTM 营收 / 上一个 TTM 营收 - 1
- 银行/保险/REIT 等金融类指标口径不适用，标记 excluded，页面默认隐藏

用法：
  python3 scripts/build_screen.py [--cache-dir .cache/screen] [--out public/screen-snapshot.json]
缓存目录里已有 companyfacts.zip / tickers.json / nasdaq.json 时直接复用，
加 --refresh 重新下载。
"""

import argparse
import json
import os
import sys
import urllib.request
import zipfile
from datetime import date, datetime, timedelta

UA = {"User-Agent": "ValueInvestingAssistant research contact@example.com"}
SOURCES = {
    "companyfacts.zip": "https://www.sec.gov/Archives/edgar/daily-index/xbrl/companyfacts.zip",
    "tickers.json": "https://www.sec.gov/files/company_tickers_exchange.json",
    "nasdaq.json": "https://api.nasdaq.com/api/screener/stocks?tableonly=true&limit=10000&offset=0&download=true",
}

FLOW_TAGS = {
    "revenue": [
        "RevenueFromContractWithCustomerExcludingAssessedTax",
        "Revenues",
        "SalesRevenueNet",
        "RevenueFromContractWithCustomerIncludingAssessedTax",
        "HealthCareOrganizationRevenue",
        "RegulatedAndUnregulatedOperatingRevenue",
        "OilAndGasRevenue",
        "RealEstateRevenueNet",
    ],
    "operating_income": ["OperatingIncomeLoss"],
    "interest_expense": ["InterestExpense", "InterestExpenseNonoperating", "InterestExpenseDebt", "InterestAndDebtExpense"],
    "ocf": ["NetCashProvidedByUsedInOperatingActivities"],
    "capex": ["PaymentsToAcquirePropertyPlantAndEquipment", "PaymentsToAcquireProductiveAssets", "PaymentsForCapitalImprovements", "CapitalExpendituresIncurredButNotYetPaid"],
    "sbc": ["ShareBasedCompensation"],
    "net_income": ["NetIncomeLoss"],
    "tax_expense": ["IncomeTaxExpenseBenefit"],
    "pretax_income": [
        "IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest",
        "IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments",
    ],
}

INSTANT_TAGS = {
    "equity": [
        "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest",
        "StockholdersEquity",
    ],
    "cash": ["CashAndCashEquivalentsAtCarryingValue"],
    "st_investments": ["ShortTermInvestments", "AvailableForSaleSecuritiesCurrent"],
    "debt_current": ["DebtCurrent", "LongTermDebtCurrent"],
    "debt_noncurrent": ["LongTermDebtNoncurrent"],
    "debt_total": ["LongTermDebt"],
    "debt_combined": ["DebtLongtermAndShorttermCombinedAmount"],
    "debt_and_capital_leases": ["DebtAndCapitalLeaseObligations"],
    "lt_debt_and_capital_leases": ["LongTermDebtAndCapitalLeaseObligations"],
    "op_lease_current": ["OperatingLeaseLiabilityCurrent"],
    "op_lease_noncurrent": ["OperatingLeaseLiabilityNoncurrent"],
    "fin_lease_current": ["FinanceLeaseLiabilityCurrent"],
    "fin_lease_noncurrent": ["FinanceLeaseLiabilityNoncurrent"],
}

FINANCIAL_SECTORS = {"Finance"}
FINANCIAL_INDUSTRY_KEYWORDS = (
    "bank", "insurance", "real estate investment trust", "reit",
    "mortgage", "capital markets", "asset management", "credit services",
    "financial", "savings", "broker",
)


def download(cache_dir: str, refresh: bool) -> None:
    os.makedirs(cache_dir, exist_ok=True)
    for name, url in SOURCES.items():
        path = os.path.join(cache_dir, name)
        if os.path.exists(path) and not refresh:
            print(f"cache hit: {name} ({os.path.getsize(path)/1e6:.1f} MB)")
            continue
        print(f"downloading {name} ...")
        headers = dict(UA)
        if name == "nasdaq.json":
            headers = {"User-Agent": "Mozilla/5.0", "Accept": "application/json"}
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req) as resp, open(path, "wb") as f:
            while chunk := resp.read(1 << 20):
                f.write(chunk)
        print(f"  done ({os.path.getsize(path)/1e6:.1f} MB)")


def parse_date(s: str) -> date:
    return datetime.strptime(s, "%Y-%m-%d").date()


def discrete_quarters(facts: list[dict]) -> list[tuple[date, float]]:
    """把累计/离散混合的流量 facts 还原成离散季度序列 [(end, val)]。"""
    # (start, end) -> (val, filed) 取最新申报
    points: dict[tuple[date, date], tuple[float, str]] = {}
    for f in facts:
        if "start" not in f or f.get("form") not in (
            "10-Q", "10-K", "20-F", "40-F", "10-Q/A", "10-K/A",
        ):
            continue
        try:
            start, end = parse_date(f["start"]), parse_date(f["end"])
        except (KeyError, ValueError):
            continue
        days = (end - start).days
        if days < 60 or days > 400:
            continue
        key = (start, end)
        filed = f.get("filed", "")
        if key not in points or filed > points[key][1]:
            points[key] = (float(f["val"]), filed)

    by_start: dict[date, list[tuple[date, float]]] = {}
    for (start, end), (val, _) in points.items():
        by_start.setdefault(start, []).append((end, val))

    quarters: dict[date, float] = {}
    for start, ends in by_start.items():
        ends.sort()
        prev_end, prev_val = None, 0.0
        for end, val in ends:
            days = (end - start).days
            if days <= 110:
                q_val = val  # 本身就是离散季度（或财年第一季累计）
            elif prev_end is not None and 60 <= (end - prev_end).days <= 130:
                q_val = val - prev_val  # 累计相减
            else:
                prev_end, prev_val = end, val
                continue
            # 同一 end 可能由多个 start 推导（离散 vs 累计相减），优先离散直报
            if end not in quarters or days <= 110:
                quarters[end] = q_val
            prev_end, prev_val = end, val
    return sorted(quarters.items())


def ttm(quarters: list[tuple[date, float]], as_of: date) -> tuple[float, date] | None:
    """最近 4 个离散季度求和；要求最新季不早于 as_of 前 210 天。"""
    qs = [(e, v) for e, v in quarters if e <= as_of + timedelta(days=45)]
    if len(qs) < 4:
        return None
    last4 = qs[-4:]
    if (as_of - last4[-1][0]).days > 210:
        return None
    span = (last4[-1][0] - last4[0][0]).days
    if not (240 <= span <= 320):
        return None
    return sum(v for _, v in last4), last4[-1][0]


def ttm_pair(quarters, as_of):
    """(最新 TTM, 上一个 TTM, 最新季 end)，用于增速。"""
    cur = ttm(quarters, as_of)
    if cur is None:
        return None
    qs = [(e, v) for e, v in quarters if e <= as_of + timedelta(days=45)]
    if len(qs) < 8:
        return cur[0], None, cur[1]
    prev4 = qs[-8:-4]
    span = (prev4[-1][0] - prev4[0][0]).days
    gap = (qs[-4][0] - prev4[-1][0]).days
    if not (240 <= span <= 320 and 60 <= gap <= 130):
        return cur[0], None, cur[1]
    return cur[0], sum(v for _, v in prev4), cur[1]


def instant_series(facts: list[dict]) -> list[tuple[date, float]]:
    by_end: dict[date, tuple[float, str]] = {}
    for f in facts:
        if "start" in f:
            continue
        try:
            end = parse_date(f["end"])
        except (KeyError, ValueError):
            continue
        filed = f.get("filed", "")
        if end not in by_end or filed > by_end[end][1]:
            by_end[end] = (float(f["val"]), filed)
    return sorted((e, v) for e, (v, _) in by_end.items())


def instant_at(series, as_of, max_age_days=210):
    cand = [(e, v) for e, v in series if e <= as_of + timedelta(days=45)]
    if not cand:
        return None
    end, val = cand[-1]
    if (as_of - end).days > max_age_days:
        return None
    return val, end


def instant_year_ago(series, ref_end):
    target = ref_end - timedelta(days=365)
    cand = [(abs((e - target).days), v) for e, v in series]
    if not cand:
        return None
    diff, val = min(cand)
    return val if diff <= 100 else None


def get_facts(company: dict, tags: list[str]) -> list[dict]:
    """在候选 tag 里选数据最新的一组（公司会换 tag，旧 tag 可能停在几年前，
    如 NUTX 营收从 RevenueFromContract... 换到 Revenues）。"""
    gaap = company.get("facts", {}).get("us-gaap", {})
    best, best_end = [], ""
    for tag in tags:
        node = gaap.get(tag)
        if not node:
            continue
        facts = node.get("units", {}).get("USD") or []
        if not facts:
            continue
        latest_end = max(f.get("end", "") for f in facts)
        if latest_end > best_end:
            best, best_end = facts, latest_end
    return best


def annual_series(facts: list[dict]) -> dict[int, float]:
    """财年年度值 {财年: val}：时长约一年的 10-K/20-F facts，同年取最新申报。"""
    by_year: dict[int, tuple[float, str]] = {}
    for f in facts:
        if "start" not in f or f.get("form") not in ("10-K", "20-F", "40-F", "10-K/A"):
            continue
        try:
            start, end = parse_date(f["start"]), parse_date(f["end"])
        except (KeyError, ValueError):
            continue
        if not (300 <= (end - start).days <= 400):
            continue
        year = end.year
        filed = f.get("filed", "")
        if year not in by_year or filed > by_year[year][1]:
            by_year[year] = (float(f["val"]), filed)
    return {y: v for y, (v, _) in by_year.items()}


def compute_metrics(company: dict, as_of: date) -> dict | None:
    flow = {}
    period_end = None
    for key, tags in FLOW_TAGS.items():
        quarters = discrete_quarters(get_facts(company, tags))
        if key == "revenue":
            pair = ttm_pair(quarters, as_of)
            if pair is None:
                return None
            flow["revenue"], flow["revenue_prev"], period_end = pair
        else:
            got = ttm(quarters, as_of)
            flow[key] = got[0] if got else None

    if not flow.get("revenue") or flow["revenue"] <= 0:
        return None
    if flow.get("ocf") is None or flow.get("operating_income") is None:
        return None

    inst, inst_series = {}, {}
    for key, tags in INSTANT_TAGS.items():
        series = instant_series(get_facts(company, tags))
        inst_series[key] = series
        got = instant_at(series, as_of)
        inst[key] = got[0] if got else None

    if inst.get("equity") is None:
        return None

    # 债务 tag 各家用法不一（有的只报合并数、有的 LongTermDebt 指非流动部分），
    # 取各口径候选的最大值，避免只拿到流动部分把 D/E 算成 0
    debt_candidates = [0.0]
    if inst.get("debt_current") is not None or inst.get("debt_noncurrent") is not None:
        debt_candidates.append(
            (inst.get("debt_current") or 0) + (inst.get("debt_noncurrent") or 0)
        )
    if inst.get("debt_combined") is not None:
        debt_candidates.append(inst["debt_combined"])
    if inst.get("debt_and_capital_leases") is not None:
        debt_candidates.append(inst["debt_and_capital_leases"])
    if inst.get("debt_total") is not None:
        debt_candidates.append(inst["debt_total"] + (inst.get("debt_current") or 0))
    if inst.get("lt_debt_and_capital_leases") is not None:
        debt_candidates.append(
            inst["lt_debt_and_capital_leases"] + (inst.get("debt_current") or 0)
        )
    debt = max(debt_candidates)

    leases = sum(
        inst.get(k) or 0
        for k in ("op_lease_current", "op_lease_noncurrent",
                  "fin_lease_current", "fin_lease_noncurrent")
    )
    cash = (inst.get("cash") or 0) + (inst.get("st_investments") or 0)
    equity = inst["equity"]

    capex = flow.get("capex") or 0
    fcf = flow["ocf"] - capex
    sbc = flow.get("sbc")
    interest = flow.get("interest_expense")
    oi = flow["operating_income"]
    revenue = flow["revenue"]

    # ROIC
    tax_rate = 0.21
    if flow.get("pretax_income") and flow["pretax_income"] > 0 and flow.get("tax_expense") is not None:
        tax_rate = min(max(flow["tax_expense"] / flow["pretax_income"], 0.0), 0.35)
    nopat = oi * (1 - tax_rate)
    invested = debt + leases + equity - cash
    invested_prev = None
    if period_end:
        parts = []
        for key in ("equity", "debt_current", "debt_noncurrent",
                    "op_lease_current", "op_lease_noncurrent",
                    "fin_lease_current", "fin_lease_noncurrent",
                    "cash", "st_investments"):
            parts.append(instant_year_ago(inst_series[key], period_end))
        if parts[0] is not None:
            debt_prev = (parts[1] or 0) + (parts[2] or 0)
            leases_prev = sum(p or 0 for p in parts[3:7])
            cash_prev = (parts[7] or 0) + (parts[8] or 0)
            invested_prev = debt_prev + leases_prev + parts[0] - cash_prev
    avg_invested = (
        (invested + invested_prev) / 2
        if invested_prev is not None and invested_prev > 0
        else invested
    )
    roic_incl_leases = (
        nopat / avg_invested if avg_invested and avg_invested > 0 else None
    )
    # 默认 ROIC 不含租赁（与主流筛选器口径一致，阈值才可比）；
    # 含租赁版本单独给出，租赁重的公司（医疗运营商等）差距很大
    invested_ex = debt + equity - cash
    roic = nopat / invested_ex if invested_ex and invested_ex > 0 else None

    return {
        "periodEnd": period_end.isoformat() if period_end else None,
        "revenueTtm": revenue,
        "revenueGrowth": (
            revenue / flow["revenue_prev"] - 1
            if flow.get("revenue_prev") and flow["revenue_prev"] > 0
            else None
        ),
        "operatingMargin": oi / revenue,
        "fcfTtm": fcf,
        "fcfMargin": fcf / revenue,
        "fcfAfterSbcTtm": (fcf - sbc) if sbc is not None else None,
        "interestCoverage": (oi / interest) if interest and interest > 0 else None,
        "interestExpenseTtm": interest,
        "debt": debt,
        "leases": leases,
        "cash": cash,
        "equity": equity,
        "debtToEquity": (debt / equity) if equity > 0 else None,
        "roic": roic,
        "roicInclLeases": roic_incl_leases,
        "netIncomeTtm": flow.get("net_income"),
        "history": _history(company),
    }


def _history(company: dict) -> list[dict]:
    """近 5 个财年：营收/净利润/经营现金流/资本支出/FCF（估值页数据校验区）。
    年度值优先取 10-K 年度 fact；资本支出等缺失时用离散季度拼财年。"""
    series = {
        k: annual_series(get_facts(company, FLOW_TAGS[k]))
        for k in ("revenue", "net_income", "ocf", "capex")
    }
    quarters = {
        k: discrete_quarters(get_facts(company, FLOW_TAGS[k]))
        for k in ("ocf", "capex")
    }
    years = sorted(set().union(*[set(v) for v in series.values()]))[-5:]
    out = []
    for y in years:
        vals = {}
        for k in ("ocf", "capex"):
            v = series[k].get(y)
            if v is None:
                qs = [(e, val) for e, val in quarters[k] if e.year == y or (e.year == y + 1 and e.month <= 2)]
                # 取该财年内最后 4 个离散季度
                qs = qs[-4:]
                if len(qs) == 4 and (qs[-1][0] - qs[0][0]).days >= 240:
                    v = sum(val for _, val in qs)
            vals[k] = v
        ocf, capex = vals["ocf"], vals["capex"]
        out.append({
            "year": y,
            "revenue": series["revenue"].get(y),
            "netIncome": series["net_income"].get(y),
            "ocf": ocf,
            "capex": (-capex if capex is not None else None),
            "fcf": (ocf - capex) if ocf is not None and capex is not None else ocf,
        })
    return out

def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache-dir", default=".cache/screen")
    ap.add_argument("--out", default="public/screen-snapshot.json")
    ap.add_argument("--refresh", action="store_true")
    args = ap.parse_args()

    download(args.cache_dir, args.refresh)
    as_of = date.today()

    with open(os.path.join(args.cache_dir, "tickers.json")) as f:
        tickers = json.load(f)
    universe = {}
    for cik, name, ticker, exchange in tickers["data"]:
        if exchange in ("Nasdaq", "NYSE", "CBOE", "TXSE"):
            universe.setdefault(cik, []).append((ticker, name, exchange))
    print(f"universe CIKs: {len(universe)}")

    with open(os.path.join(args.cache_dir, "nasdaq.json")) as f:
        nasdaq_rows = json.load(f)["data"]["rows"]
    market = {}
    for r in nasdaq_rows:
        try:
            mktcap = float(r.get("marketCap") or 0)
            price = float((r.get("lastsale") or "0").replace("$", "").replace(",", ""))
        except ValueError:
            continue
        if mktcap > 0 and price > 0:
            market[r["symbol"].upper()] = {
                "price": price,
                "marketCap": mktcap,
                "sector": r.get("sector") or "",
                "industry": r.get("industry") or "",
                "volume": r.get("volume"),
            }
    print(f"market rows: {len(market)}")

    rows = []
    skipped = 0
    zf = zipfile.ZipFile(os.path.join(args.cache_dir, "companyfacts.zip"))
    names = set(zf.namelist())
    for cik, listings in universe.items():
        fname = f"CIK{cik:010d}.json"
        if fname not in names:
            skipped += 1
            continue
        # 同一 CIK 多个代码（不同股类）取市值最大的
        candidates = [(t, n, e) for t, n, e in listings if t.upper() in market]
        if not candidates:
            skipped += 1
            continue
        ticker, name, exchange = max(
            candidates, key=lambda x: market[x[0].upper()]["marketCap"]
        )
        try:
            company = json.loads(zf.read(fname))
        except Exception:
            skipped += 1
            continue
        m = compute_metrics(company, as_of)
        if m is None:
            skipped += 1
            continue
        mk = market[ticker.upper()]
        ev = mk["marketCap"] + m["debt"] - m["cash"]
        ev_incl_leases = ev + m["leases"]
        industry_l = mk["industry"].lower()
        excluded = mk["sector"] in FINANCIAL_SECTORS or any(
            k in industry_l for k in FINANCIAL_INDUSTRY_KEYWORDS
        )
        rows.append({
            "ticker": ticker.upper(),
            "name": name.title() if name.isupper() else name,
            "exchange": exchange,
            "sector": mk["sector"],
            "industry": mk["industry"],
            "price": round(mk["price"], 2),
            "marketCap": round(mk["marketCap"]),
            "enterpriseValue": round(ev),
            "evToFcf": round(ev / m["fcfTtm"], 2) if m["fcfTtm"] > 0 else None,
            "evToFcfInclLeases": (
                round(ev_incl_leases / m["fcfTtm"], 2) if m["fcfTtm"] > 0 else None
            ),
            "pe": (
                round(mk["marketCap"] / m["netIncomeTtm"], 2)
                if m["netIncomeTtm"] and m["netIncomeTtm"] > 0
                else None
            ),
            "periodEnd": m["periodEnd"],
            "revenueTtm": round(m["revenueTtm"]),
            "revenueGrowth": _round(m["revenueGrowth"], 4),
            "operatingMargin": _round(m["operatingMargin"], 4),
            "fcfTtm": round(m["fcfTtm"]),
            "fcfMargin": _round(m["fcfMargin"], 4),
            "fcfAfterSbcTtm": (
                round(m["fcfAfterSbcTtm"]) if m["fcfAfterSbcTtm"] is not None else None
            ),
            "interestCoverage": _round(m["interestCoverage"], 2),
            "debtToEquity": _round(m["debtToEquity"], 3),
            "roic": _round(m["roic"], 4),
            "roicInclLeases": _round(m["roicInclLeases"], 4),
            "excludedFinancial": excluded,
            "history": [
                {k: (round(v) if isinstance(v, float) else v) for k, v in h.items()}
                for h in m["history"]
            ],
            "fcfAvg3y": (
                round(sum(fcfs[-3:]) / len(fcfs[-3:]))
                if (fcfs := [h["fcf"] for h in m["history"] if h["fcf"] is not None])
                else None
            ),
        })

    rows.sort(key=lambda r: r["ticker"])
    snapshot = {
        "generatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "asOf": as_of.isoformat(),
        "universeCiks": len(universe),
        "rowCount": len(rows),
        "methodology": (
            "基本面来自 SEC EDGAR companyfacts（TTM 由离散季度拼出）；"
            "EV/FCF 与 ROIC 默认不含租赁（与主流筛选器可比），另给含租赁版本；"
            "股价与市值来自 Nasdaq 官网公开接口（临时，产品化前换授权数据源）；"
            "金融类（银行/保险/REIT 等）指标口径不适用，默认隐藏。"
        ),
        "rows": rows,
    }
    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    with open(args.out, "w") as f:
        json.dump(snapshot, f, ensure_ascii=False, separators=(",", ":"))
    print(f"rows: {len(rows)} skipped: {skipped} -> {args.out} "
          f"({os.path.getsize(args.out)/1e6:.2f} MB)")

    # 默认条件（Haofeng 截图）验证名单
    def passes(r):
        return (
            not r["excludedFinancial"]
            and r["fcfTtm"] > 0
            and r["evToFcf"] is not None and r["evToFcf"] < 20
            and (r["interestCoverage"] is None or r["interestCoverage"] > 5)
            and r["debtToEquity"] is not None and r["debtToEquity"] < 1
            and r["roic"] is not None and r["roic"] > 0.20
            and r["operatingMargin"] > 0.10
            and r["revenueGrowth"] is not None and r["revenueGrowth"] > 0.10
        )

    hits = [r for r in rows if passes(r)]
    hits.sort(key=lambda r: r["evToFcf"])
    print(f"\n默认条件命中: {len(hits)} 只")
    for r in hits:
        print(f"  {r['ticker']:6s} EV/FCF {r['evToFcf']:6.2f} ROIC {r['roic']*100:5.1f}% "
              f"营收增速 {r['revenueGrowth']*100:6.1f}% 营业利润率 {r['operatingMargin']*100:5.1f}% "
              f"D/E {r['debtToEquity']:.2f} 市值 ${r['marketCap']/1e9:.1f}B {r['industry']}")
    for probe in ("PACS", "ENSG", "NUTX"):
        r = next((x for x in rows if x["ticker"] == probe), None)
        print(f"probe {probe}: {json.dumps(r, ensure_ascii=False) if r else 'NOT IN ROWS'}")
    return 0


def _round(v, nd):
    return round(v, nd) if v is not None else None


if __name__ == "__main__":
    sys.exit(main())
