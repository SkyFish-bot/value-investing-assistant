"use client";

/** 首页引导页：讲清定位与价值主张，入口指向筛选/报告库/订阅。 */

import Link from "next/link";
import { useI18n } from "@/lib/i18n";

export default function HomePage() {
  const { t } = useI18n();
  const points = [
    [t.heroPoint1Title, t.heroPoint1],
    [t.heroPoint2Title, t.heroPoint2],
    [t.heroPoint3Title, t.heroPoint3],
  ];
  const entries = [
    ["/screen", t.entryScreen, t.entryScreenDesc],
    ["/explore", t.entryReports, t.entryReportsDesc],
    ["/subscriptions", t.entrySubscriptions, t.entrySubscriptionsDesc],
  ];
  return (
    <main className="page">
      <section className="hero">
        <p className="hero-kicker">{t.heroKicker}</p>
        <h1 className="hero-title">{t.heroTitle}</h1>
        <p className="hero-subtitle">{t.heroSubtitle}</p>
        <div className="hero-stats">
          <div><strong>101</strong><span>筛选命中</span></div>
          <div><strong>104</strong><span>深度报告</span></div>
          <div><strong>DCF</strong><span>安全边际估值</span></div>
          <div><strong>A–D</strong><span>数据分诊</span></div>
        </div>
      </section>

      <div className="hero-points">
        {points.map(([title, desc]) => (
          <div className="card hero-point" key={title}>
            <strong>{title}</strong>
            <p>{desc}</p>
          </div>
        ))}
      </div>

      <div className="hero-entries">
        {entries.map(([href, title, desc]) => (
          <Link key={href} href={href} className="card hero-entry">
            <strong>
              {title} <span aria-hidden="true">→</span>
            </strong>
            <p>{desc}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
