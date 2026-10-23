"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatCurrency } from "@/lib/utils";
import {
  Home,
  Wallet,
  PieChart,
  BarChart3,
  MoreHorizontal,
  Shield,
  Car,
  Gem,
  Landmark,
  AlertTriangle,
  Target,
  TrendingUp,
  TrendingDown,
} from "lucide-react";

interface DashboardData {
  metrics: {
    totalAssets: number;
    netWorth: number;
    investableAssets: number;
    totalLiability: number;
    totalCash: number;
    totalInvestment: number;
    totalPhysical: number;
    totalInsuranceCashValue: number;
    totalInsuranceCoverage: number;
    liabilityRatio: number;
  };
  assetStructure: Array<{ name: string; value: number; color: string }>;
  investableStructure: Array<{ name: string; value: number; color: string }>;
  deviations: Array<{
    assetClass: string;
    actualPercent: number;
    targetPercent: number;
    deviation: number;
    exceedsThreshold: boolean;
  }>;
  reminders: Array<{
    type: "deviation" | "premium" | "payment";
    title: string;
    detail: string;
  }>;
}

function SvgPieChart({
  data,
  size = 160,
  innerRadius = 50,
  centerLabel = "总资产",
}: {
  data: Array<{ name: string; value: number; color: string }>;
  size?: number;
  innerRadius?: number;
  centerLabel?: string;
}) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (total === 0) {
    return (
      <div
        className="flex items-center justify-center text-text-secondary text-xs"
        style={{ width: size, height: size }}
      >
        暂无数据
      </div>
    );
  }

  const radius = size / 2 - 4;
  const center = size / 2;
  const valid = data.filter((d) => d.value > 0);
  // 只有一个类别时直接画满圆环，避免 SVG 弧线在 angle=2π 时退化不可见
  const single = valid.length === 1;

  let currentAngle = -Math.PI / 2;
  const paths = valid.map((d) => {
    const angle = (d.value / total) * Math.PI * 2;
    const x1 = center + radius * Math.cos(currentAngle);
    const y1 = center + radius * Math.sin(currentAngle);
    const x2 = center + radius * Math.cos(currentAngle + angle);
    const y2 = center + radius * Math.sin(currentAngle + angle);
    const largeArc = angle > Math.PI ? 1 : 0;
    const path = `M ${center} ${center} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`;
    currentAngle += angle;
    return { ...d, path };
  });

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {single ? (
          <circle cx={center} cy={center} r={radius} fill={valid[0].color} />
        ) : (
          paths.map((p, i) => (
            <path key={i} d={p.path} fill={p.color} stroke="white" strokeWidth={2} />
          ))
        )}
        <circle cx={center} cy={center} r={innerRadius} fill="white" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-2">
        <div className="text-xs text-text-secondary">{centerLabel}</div>
        <div className="text-xs md:text-sm font-bold">{formatCurrency(total)}</div>
      </div>
    </div>
  );
}

/**
 * 图例 + 扇区开关：点击图例可切换显示/隐藏对应类别。
 * 隐藏后饼图按剩余类别重新计算占比（占比口径随显隐变化）。
 */
function PieLegend({
  data,
  hidden,
  onToggle,
}: {
  data: Array<{ name: string; value: number; color: string }>;
  hidden: Set<string>;
  onToggle: (name: string) => void;
}) {
  const visibleTotal = data.reduce((s, d) => (hidden.has(d.name) ? s : s + d.value), 0);
  return (
    <div className="mt-3 flex flex-wrap justify-center gap-x-3 gap-y-1">
      {data.map((s) => {
        const off = hidden.has(s.name);
        const pct = !off && visibleTotal > 0 ? ((s.value / visibleTotal) * 100).toFixed(1) : "0";
        return (
          <button
            key={s.name}
            type="button"
            onClick={() => onToggle(s.name)}
            title={off ? `显示「${s.name}」` : `隐藏「${s.name}」`}
            className={`flex items-center gap-1.5 text-xs px-1.5 py-0.5 rounded transition ${
              off ? "opacity-40" : "hover:bg-page"
            }`}
          >
            <span
              className="w-3 h-3 rounded-full shrink-0 border"
              style={{ backgroundColor: s.color, borderColor: off ? s.color : "transparent" }}
            />
            <span className={off ? "line-through" : ""}>{s.name}</span>
            <span className="text-text-tertiary">{off ? "--" : `${pct}%`}</span>
          </button>
        );
      })}
    </div>
  );
}

export default function DashboardClient() {
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  // 饼图类别显隐开关（资产结构 / 可投资资产分布各自独立）
  const [hiddenAsset, setHiddenAsset] = useState<Set<string>>(new Set());
  const [hiddenInvest, setHiddenInvest] = useState<Set<string>>(new Set());

  function toggleHidden(set: Set<string>, setter: (s: Set<string>) => void, name: string) {
    const next = new Set(set);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    setter(next);
  }

  async function fetchDashboard() {
    const res = await fetch("/api/dashboard");
    if (res.ok) {
      const json = await res.json();
      setData(json);
    }
    setLoading(false);
  }

  useEffect(() => {
    fetchDashboard();
  }, []);

  const handleLogout = async () => {
    await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    router.push("/login");
    router.refresh();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-page flex items-center justify-center">
        <div className="text-text-secondary">加载中...</div>
      </div>
    );
  }

  const m = data?.metrics;
  const hasReminders = (data?.reminders?.length || 0) > 0;
  const hasDeviations = (data?.deviations?.filter((d) => d.exceedsThreshold).length || 0) > 0;

  return (
    <div className="min-h-screen pb-20 md:pb-0 bg-page">
      {/* 顶部导航 */}
      <header className="bg-primary text-white">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Landmark className="w-5 h-5" />
            <span className="text-lg font-bold">财富终端</span>
            <span className="text-xs bg-primary-light px-2 py-0.5 rounded ml-1">M4</span>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/history" className="text-sm hover:text-primary-faint">变更历史</Link>
            <Link href="/settings" className="text-sm hover:text-primary-faint hidden md:inline">设置</Link>
            <button onClick={handleLogout} className="text-sm hover:text-primary-faint">登出</button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {/* 提醒栏 */}
        {hasReminders && (
          <div className="space-y-2">
            {data?.reminders.map((r, i) => (
              <div
                key={i}
                className={`rounded-lg p-3 flex items-start gap-3 ${
                  r.type === "deviation"
                    ? "bg-red-50 border border-red-200"
                    : r.type === "premium"
                    ? "bg-amber-50 border border-amber-200"
                    : "bg-blue-50 border border-blue-200"
                }`}
              >
                {r.type === "deviation" ? (
                  <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                ) : r.type === "premium" ? (
                  <Shield className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                ) : (
                  <TrendingDown className="w-5 h-5 text-blue-500 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="text-sm font-semibold">{r.title}</div>
                  <div className="text-xs text-text-secondary">{r.detail}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 核心指标卡片 */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-card rounded-lg p-4 shadow-sm border-l-4 border-primary">
            <div className="text-text-secondary text-xs">总资产</div>
            <div className="text-lg font-bold mt-1">{formatCurrency(m?.totalAssets || 0)}</div>
          </div>
          <div className="bg-card rounded-lg p-4 shadow-sm border-l-4 border-accent-teal">
            <div className="text-text-secondary text-xs">净资产</div>
            <div className="text-lg font-bold mt-1">{formatCurrency(m?.netWorth || 0)}</div>
          </div>
          <div className="bg-card rounded-lg p-4 shadow-sm border-l-4 border-accent-purple">
            <div className="text-text-secondary text-xs">总负债</div>
            <div className="text-lg font-bold mt-1">{formatCurrency(m?.totalLiability || 0)}</div>
          </div>
          <div className="bg-card rounded-lg p-4 shadow-sm border-l-4 border-semantic-warning">
            <div className="text-text-secondary text-xs">负债率</div>
            <div className="text-lg font-bold mt-1">
              {m?.liabilityRatio === -1 ? "资不抵债" : `${(m?.liabilityRatio || 0).toFixed(1)}%`}
            </div>
          </div>
        </div>

        {/* 资产细项 */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div className="bg-card rounded-lg p-3 shadow-sm text-center">
            <Wallet className="w-5 h-5 mx-auto text-primary mb-1" />
            <div className="text-xs text-text-secondary">现金</div>
            <div className="text-sm font-bold">{formatCurrency(m?.totalCash || 0)}</div>
          </div>
          <div className="bg-card rounded-lg p-3 shadow-sm text-center">
            <TrendingUp className="w-5 h-5 mx-auto text-accent-teal mb-1" />
            <div className="text-xs text-text-secondary">投资</div>
            <div className="text-sm font-bold">{formatCurrency(m?.totalInvestment || 0)}</div>
          </div>
          <div className="bg-card rounded-lg p-3 shadow-sm text-center">
            <Gem className="w-5 h-5 mx-auto text-accent-purple mb-1" />
            <div className="text-xs text-text-secondary">实物</div>
            <div className="text-sm font-bold">{formatCurrency(m?.totalPhysical || 0)}</div>
          </div>
          <div className="bg-card rounded-lg p-3 shadow-sm text-center">
            <Shield className="w-5 h-5 mx-auto text-accent-orange mb-1" />
            <div className="text-xs text-text-secondary">保险现金值</div>
            <div className="text-sm font-bold">{formatCurrency(m?.totalInsuranceCashValue || 0)}</div>
          </div>
          <div className="bg-card rounded-lg p-3 shadow-sm text-center">
            <Target className="w-5 h-5 mx-auto text-semantic-success mb-1" />
            <div className="text-xs text-text-secondary">可投资资产</div>
            <div className="text-sm font-bold">{formatCurrency(m?.investableAssets || 0)}</div>
          </div>
        </div>

        {/* 图表区 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-card rounded-lg p-4 shadow-sm">
            <h3 className="font-bold text-sm mb-3">资产结构</h3>
            <div className="flex flex-col items-center">
              <SvgPieChart
                data={(data?.assetStructure || []).filter((s) => !hiddenAsset.has(s.name))}
                size={180}
                innerRadius={55}
              />
              <PieLegend
                data={data?.assetStructure || []}
                hidden={hiddenAsset}
                onToggle={(n) => toggleHidden(hiddenAsset, setHiddenAsset, n)}
              />
            </div>
          </div>
          <div className="bg-card rounded-lg p-4 shadow-sm">
            <h3 className="font-bold text-sm mb-3">可投资资产分布</h3>
            <div className="flex flex-col items-center">
              <SvgPieChart
                data={(data?.investableStructure || []).filter((s) => !hiddenInvest.has(s.name))}
                size={180}
                innerRadius={55}
                centerLabel="可投资"
              />
              <PieLegend
                data={data?.investableStructure || []}
                hidden={hiddenInvest}
                onToggle={(n) => toggleHidden(hiddenInvest, setHiddenInvest, n)}
              />
            </div>
          </div>
        </div>

        {/* 再平衡偏离度 */}
        {hasDeviations && (
          <div className="bg-card rounded-lg p-4 shadow-sm">
            <h3 className="font-bold text-sm mb-3 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-danger" />
              仓位偏离提醒
            </h3>
            <div className="space-y-2">
              {data?.deviations
                .filter((d) => d.exceedsThreshold)
                .map((d, i) => (
                  <div key={i} className="flex items-center justify-between p-2 bg-red-50 rounded">
                    <span className="text-sm font-medium">{d.assetClass}</span>
                    <span className="text-sm text-danger">
                      实际 {d.actualPercent.toFixed(1)}% / 目标 {d.targetPercent.toFixed(1)}%
                    </span>
                  </div>
                ))}
            </div>
            <Link
              href="/target-config"
              className="inline-block mt-3 text-sm text-accent-teal hover:underline"
            >
              前往目标配置 →
            </Link>
          </div>
        )}

        {/* 快捷操作 */}
        <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
          <Link href="/transactions/new" className="bg-card rounded-lg p-3 shadow-sm hover:shadow-md transition text-center">
            <div className="text-xl mb-1">➕</div>
            <div className="text-xs font-medium">记一笔</div>
          </Link>
          <Link href="/transfer" className="bg-card rounded-lg p-3 shadow-sm hover:shadow-md transition text-center">
            <div className="text-xl mb-1">🔄</div>
            <div className="text-xs font-medium">转账</div>
          </Link>
          <Link href="/accounts/new" className="bg-card rounded-lg p-3 shadow-sm hover:shadow-md transition text-center">
            <div className="text-xl mb-1">🏦</div>
            <div className="text-xs font-medium">新账户</div>
          </Link>
          <Link href="/physical-assets/new" className="bg-card rounded-lg p-3 shadow-sm hover:shadow-md transition text-center">
            <div className="text-xl mb-1">🏠</div>
            <div className="text-xs font-medium">实物资产</div>
          </Link>
          <Link href="/insurances/new" className="bg-card rounded-lg p-3 shadow-sm hover:shadow-md transition text-center">
            <div className="text-xl mb-1">🛡️</div>
            <div className="text-xs font-medium">保单</div>
          </Link>
          <Link href="/liabilities/new" className="bg-card rounded-lg p-3 shadow-sm hover:shadow-md transition text-center">
            <div className="text-xl mb-1">📋</div>
            <div className="text-xs font-medium">负债</div>
          </Link>
        </div>

        {/* 模块入口 */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Link href="/accounts" className="bg-card rounded-lg p-4 shadow-sm hover:shadow-md transition">
            <div className="flex items-center gap-2 mb-2">
              <Wallet className="w-5 h-5 text-primary" />
              <span className="font-medium text-sm">现金账户</span>
            </div>
            <div className="text-xs text-text-secondary">管理银行账户与余额</div>
          </Link>
          <Link href="/investments" className="bg-card rounded-lg p-4 shadow-sm hover:shadow-md transition">
            <div className="flex items-center gap-2 mb-2">
              <PieChart className="w-5 h-5 text-accent-teal" />
              <span className="font-medium text-sm">投资标的</span>
            </div>
            <div className="text-xs text-text-secondary">基金、黄金、债券等</div>
          </Link>
          <Link href="/physical-assets" className="bg-card rounded-lg p-4 shadow-sm hover:shadow-md transition">
            <div className="flex items-center gap-2 mb-2">
              <Home className="w-5 h-5 text-accent-purple" />
              <span className="font-medium text-sm">实物资产</span>
            </div>
            <div className="text-xs text-text-secondary">房产、车辆、贵重物品</div>
          </Link>
          <Link href="/insurances" className="bg-card rounded-lg p-4 shadow-sm hover:shadow-md transition">
            <div className="flex items-center gap-2 mb-2">
              <Shield className="w-5 h-5 text-accent-orange" />
              <span className="font-medium text-sm">保险</span>
            </div>
            <div className="text-xs text-text-secondary">保障型与储蓄型保单</div>
          </Link>
          <Link href="/liabilities" className="bg-card rounded-lg p-4 shadow-sm hover:shadow-md transition">
            <div className="flex items-center gap-2 mb-2">
              <TrendingDown className="w-5 h-5 text-danger" />
              <span className="font-medium text-sm">负债</span>
            </div>
            <div className="text-xs text-text-secondary">房贷、车贷、消费贷</div>
          </Link>
          <Link href="/target-config" className="bg-card rounded-lg p-4 shadow-sm hover:shadow-md transition">
            <div className="flex items-center gap-2 mb-2">
              <Target className="w-5 h-5 text-semantic-success" />
              <span className="font-medium text-sm">目标配置</span>
            </div>
            <div className="text-xs text-text-secondary">资产配置目标与再平衡</div>
          </Link>
          <Link href="/reports" className="bg-card rounded-lg p-4 shadow-sm hover:shadow-md transition">
            <div className="flex items-center gap-2 mb-2">
              <BarChart3 className="w-5 h-5 text-primary" />
              <span className="font-medium text-sm">收支报表</span>
            </div>
            <div className="text-xs text-text-secondary">月度/年度收支分析</div>
          </Link>
          <Link href="/history" className="bg-card rounded-lg p-4 shadow-sm hover:shadow-md transition">
            <div className="flex items-center gap-2 mb-2">
              <MoreHorizontal className="w-5 h-5 text-accent-gray" />
              <span className="font-medium text-sm">变更历史</span>
            </div>
            <div className="text-xs text-text-secondary">数据修改审计日志</div>
          </Link>
        </div>

        {/* 免责声明 */}
        <div className="text-center text-xs text-text-tertiary py-4">
          本工具仅为资产台账记录，不构成投资建议，市场有风险，投资需谨慎。
        </div>
      </main>

      {/* 手机底部 Tab 导航 */}
      <nav className="fixed bottom-0 left-0 right-0 bg-card border-t border-divider md:hidden z-10">
        <div className="grid grid-cols-4 h-14">
          <Link href="/dashboard" className="flex flex-col items-center justify-center text-primary">
            <Home className="w-5 h-5" />
            <span className="text-[10px] mt-0.5">首页</span>
          </Link>
          <Link href="/accounts" className="flex flex-col items-center justify-center text-text-secondary">
            <Wallet className="w-5 h-5" />
            <span className="text-[10px] mt-0.5">账户</span>
          </Link>
          <Link href="/investments" className="flex flex-col items-center justify-center text-text-secondary">
            <PieChart className="w-5 h-5" />
            <span className="text-[10px] mt-0.5">投资</span>
          </Link>
          <Link href="/more" className="flex flex-col items-center justify-center text-text-secondary">
            <MoreHorizontal className="w-5 h-5" />
            <span className="text-[10px] mt-0.5">更多</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
