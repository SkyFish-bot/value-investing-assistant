"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function TopNav() {
  const pathname = usePathname();
  const isHome = pathname === "/" || pathname.startsWith("/stocks");
  const isExplore = pathname.startsWith("/explore");

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link href="/" className="brand">
          价值投资助手
          <span className="brand-sub">活的投资论文</span>
        </Link>
        <nav className="nav">
          <Link href="/" className={isHome ? "active" : undefined}>
            我的订阅
          </Link>
          <Link href="/explore" className={isExplore ? "active" : undefined}>
            探索新股
          </Link>
        </nav>
      </div>
    </header>
  );
}
