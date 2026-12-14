import type { Metadata, Viewport } from "next";
import TopNav from "@/components/TopNav";
import "./globals.css";

export const metadata: Metadata = {
  title: "价值投资助手",
  description:
    "小型 LLM 价值投资助手：维护活的投资论文，只在基本面变化动摇或强化论文时提醒。信息工具，非投资建议。",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>
        <TopNav />
        <div className="shell">
          <main>{children}</main>
          <footer className="footer">
            价值投资助手 · 信息获取与整合工具，非投资建议。投资决策始终在人。
          </footer>
        </div>
      </body>
    </html>
  );
}
