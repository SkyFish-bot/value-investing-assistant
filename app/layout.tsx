import type { Metadata, Viewport } from "next";
import Footer from "@/components/Footer";
import TopNav from "@/components/TopNav";
import { LanguageProvider } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: "价值投资助手 · Value Investing Assistant",
  description:
    "小型 LLM 价值投资助手：维护活的投资论文，只在基本面变化动摇或强化论文时提醒。信息工具，非投资建议。",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0a0c10",
};

/**
 * 首屏前同步主题，避免闪烁：默认深色，用户切过浅色则尊重其选择。
 */
const THEME_INIT = `(function(){try{var t=localStorage.getItem("via-theme");document.documentElement.dataset.theme=t==="light"?"light":"dark";}catch(e){document.documentElement.dataset.theme="dark";}})();`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
      </head>
      <body>
        <LanguageProvider>
          <TopNav />
          <div className="shell">
            <main>{children}</main>
            <Footer />
          </div>
        </LanguageProvider>
      </body>
    </html>
  );
}
