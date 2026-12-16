"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useI18n, type Lang } from "@/lib/i18n";

const THEME_KEY = "via-theme";
type Theme = "dark" | "light";

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 17.5 8.5 11l4 3.5L21 5.5" />
        <path d="M15.5 5.5H21V11" />
      </svg>
    </span>
  );
}

function SunIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8Z" />
    </svg>
  );
}

export default function TopNav() {
  const pathname = usePathname();
  const { lang, setLang, t } = useI18n();
  const [theme, setTheme] = useState<Theme>("dark");

  const isHome = pathname === "/" || pathname.startsWith("/stocks");
  const isScreen = pathname.startsWith("/screen");
  const isExplore = pathname.startsWith("/explore");

  useEffect(() => {
    const current =
      document.documentElement.dataset.theme === "light" ? "light" : "dark";
    setTheme(current);
  }, []);

  function toggleTheme() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch {
      /* 忽略持久化失败 */
    }
  }

  const langs: { value: Lang; label: string }[] = [
    { value: "zh", label: "中文" },
    { value: "en", label: "EN" },
  ];

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link href="/" className="brand">
          <BrandMark />
          <span className="brand-text">
            {t.brand}
            <span className="brand-sub">{t.brandSub}</span>
          </span>
        </Link>
        <nav className="nav">
          <Link href="/" className={isHome ? "active" : undefined}>
            {t.navHome}
          </Link>
          <Link href="/screen" className={isScreen ? "active" : undefined}>
            {t.navScreen}
          </Link>
          <Link href="/explore" className={isExplore ? "active" : undefined}>
            {t.navExplore}
          </Link>
          <Link
            href="/subscriptions"
            className={pathname.startsWith("/subscriptions") ? "active" : undefined}
          >
            {t.navSubscriptions}
          </Link>
        </nav>
        <div className="topbar-tools">
          <div className="lang-switch" role="group" aria-label="Language / 语言">
            {langs.map((l) => (
              <button
                key={l.value}
                type="button"
                className={lang === l.value ? "active" : undefined}
                aria-pressed={lang === l.value}
                onClick={() => setLang(l.value)}
              >
                {l.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="theme-btn"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? t.themeToLight : t.themeToDark}
            title={theme === "dark" ? t.themeToLight : t.themeToDark}
          >
            {theme === "dark" ? <SunIcon /> : <MoonIcon />}
          </button>
        </div>
      </div>
    </header>
  );
}
