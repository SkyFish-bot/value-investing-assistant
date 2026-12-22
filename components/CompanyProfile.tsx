"use client";
import { getProfile } from "@/lib/profiles";
export default function CompanyProfile({ ticker }: { ticker: string }) {
  const p = getProfile(ticker);
  if (!p) return null;
  return (
    <section className="card profile-card">
      <h2>公司概况</h2>
      {p.intro.split("\n").filter(Boolean).map((para, i) => <p key={i}>{para}</p>)}
      <table className="valuation-table profile-facts"><tbody>
        {p.facts.map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td></tr>)}
      </tbody></table>
      <h3>历史沿革</h3>
      <p>{p.history}</p>
      <h3>当前状况</h3>
      <p>{p.current}</p>
    </section>
  );
}
