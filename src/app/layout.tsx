import type { Metadata, Viewport } from "next";
import "./globals.css";
import { initMarketCron } from "@/lib/market-cron-init";

// 服务端初始化定时任务（全局只执行一次）
if (typeof window === "undefined") {
  initMarketCron();
}

export const metadata: Metadata = {
  title: "个人财富管理终端",
  description: "个人自用版财富管理工具",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#1E3A5F",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-page">{children}</body>
    </html>
  );
}
