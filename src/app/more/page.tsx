import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import { BottomNav } from "@/components/BottomNav";
import {
  BarChart3,
  Target,
  Settings,
  History,
  FileSpreadsheet,
  Database,
  Shield,
  HelpCircle,
} from "lucide-react";

const menuItems = [
  { href: "/reports", label: "收支报表", icon: BarChart3, desc: "月度/年度收支分析" },
  { href: "/target-config", label: "目标配置", icon: Target, desc: "资产配置与再平衡" },
  { href: "/history", label: "变更历史", icon: History, desc: "数据修改审计日志" },
  { href: "/export", label: "Excel 导出", icon: FileSpreadsheet, desc: "全量台账导出" },
  { href: "/backup", label: "数据备份", icon: Database, desc: "手动导出与自动备份" },
  { href: "/settings", label: "系统设置", icon: Settings, desc: "密码修改与系统信息" },
  { href: "/help", label: "使用说明", icon: HelpCircle, desc: "功能介绍与操作指南" },
];

export default async function MorePage() {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <div className="min-h-screen pb-20 md:pb-0 bg-page">
      <PageHeader title="更多" backHref="/dashboard" />
      <main className="max-w-lg mx-auto px-4 py-6 space-y-3">
        {menuItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center gap-4 bg-card rounded-lg p-4 shadow-sm hover:shadow-md transition"
            >
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm">{item.label}</div>
                <div className="text-xs text-text-secondary">{item.desc}</div>
              </div>
              <span className="text-text-tertiary text-lg">›</span>
            </Link>
          );
        })}

        {/* 免责声明常驻展示 */}
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 mt-4">
          <div className="flex items-start gap-2">
            <Shield className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-800 leading-relaxed">
              本工具仅为资产台账记录，不构成投资建议，市场有风险，投资需谨慎。
            </p>
          </div>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
