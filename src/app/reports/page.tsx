"use client";

import { useEffect, useState } from "react";
import PageHeader from "@/components/PageHeader";
import { BottomNav } from "@/components/BottomNav";
import { formatCurrency } from "@/lib/utils";
import { TrendingUp, TrendingDown } from "lucide-react";

interface MonthlyData {
  month: number;
  income: number;
  expense: number;
}

interface CategoryData {
  name: string;
  income: number;
  expense: number;
}

export default function ReportsPage() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [month, setMonth] = useState<string>("");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  async function fetchData() {
    setLoading(true);
    const params = new URLSearchParams();
    params.set("year", year.toString());
    if (month) params.set("month", month);
    const res = await fetch(`/api/reports?${params.toString()}`);
    if (res.ok) {
      const d = await res.json();
      setData(d);
    }
    setLoading(false);
  }

  useEffect(() => {
    fetchData();
  }, [year, month]);

  const months = Array.from({ length: 12 }, (_, i) => i + 1);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-gray-500">加载中...</div>
      </div>
    );
  }

  const totalExpense = data?.totalExpense || 0;
  const expenseCategories = (data?.categories || []).filter((c: CategoryData) => c.expense > 0);

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <PageHeader title="收支报表" backHref="/dashboard" />

      <div className="p-4 space-y-4">
        {/* Filters */}
        <div className="flex gap-2">
          <select
            value={year}
            onChange={(e) => setYear(parseInt(e.target.value))}
            className="rounded-lg border border-gray-300 px-3 py-2"
          >
            {[2024, 2025, 2026, 2027].map((y) => (
              <option key={y} value={y}>{y}年</option>
            ))}
          </select>
          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-lg border border-gray-300 px-3 py-2"
          >
            <option value="">全年</option>
            {months.map((m) => (
              <option key={m} value={m}>{m}月</option>
            ))}
          </select>
        </div>

        {/* Summary */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-white rounded-xl p-4 shadow-sm text-center">
            <div className="text-xs text-gray-500 mb-1">收入</div>
            <div className="text-lg font-bold text-[#D93026]">{formatCurrency(data?.totalIncome || 0)}</div>
          </div>
          <div className="bg-white rounded-xl p-4 shadow-sm text-center">
            <div className="text-xs text-gray-500 mb-1">支出</div>
            <div className="text-lg font-bold text-[#1A8A5C]">{formatCurrency(data?.totalExpense || 0)}</div>
          </div>
          <div className="bg-white rounded-xl p-4 shadow-sm text-center">
            <div className="text-xs text-gray-500 mb-1">结余</div>
            <div className={`text-lg font-bold ${(data?.net || 0) >= 0 ? "text-[#D93026]" : "text-[#1A8A5C]"}`}>
              {formatCurrency(data?.net || 0)}
            </div>
          </div>
        </div>

        {/* Monthly trend */}
        <div className="bg-white rounded-xl p-4 shadow-sm">
          <div className="font-medium mb-3">月度趋势</div>
          <div className="space-y-2">
            {(data?.monthly || []).map((m: MonthlyData) => (
              <div key={m.month} className="flex items-center gap-3">
                <div className="w-8 text-sm text-gray-500">{m.month}月</div>
                <div className="flex-1 h-6 bg-gray-100 rounded-full overflow-hidden relative">
                  {m.income > 0 && (
                    <div
                      className="absolute left-0 top-0 h-full bg-[#D93026]/80 rounded-l-full"
                      style={{ width: `${Math.min((m.income / (Math.max(...(data?.monthly || []).map((x: MonthlyData) => Math.max(x.income, x.expense))) || 1)) * 50, 50)}%` }}
                    />
                  )}
                  {m.expense > 0 && (
                    <div
                      className="absolute right-0 top-0 h-full bg-[#1A8A5C]/80 rounded-r-full"
                      style={{ width: `${Math.min((m.expense / (Math.max(...(data?.monthly || []).map((x: MonthlyData) => Math.max(x.income, x.expense))) || 1)) * 50, 50)}%` }}
                    />
                  )}
                </div>
                <div className="w-20 text-right text-xs">
                  <span className="text-[#D93026]">+{formatCurrency(m.income).replace("¥", "")}</span>
                  <span className="text-gray-300 mx-1">|</span>
                  <span className="text-[#1A8A5C]">-{formatCurrency(m.expense).replace("¥", "")}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="flex justify-center gap-4 mt-2 text-xs">
            <span className="flex items-center gap-1"><span className="w-3 h-3 bg-[#D93026]/80 rounded-full" />收入</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 bg-[#1A8A5C]/80 rounded-full" />支出</span>
          </div>
        </div>

        {/* Category breakdown */}
        <div className="bg-white rounded-xl p-4 shadow-sm">
          <div className="font-medium mb-3">支出分类占比</div>
          {expenseCategories.length === 0 && (
            <div className="text-center text-gray-400 py-4">暂无支出数据</div>
          )}
          <div className="space-y-3">
            {expenseCategories.map((cat: CategoryData) => {
              const pct = totalExpense > 0 ? (cat.expense / totalExpense) * 100 : 0;
              return (
                <div key={cat.name}>
                  <div className="flex justify-between text-sm mb-1">
                    <span>{cat.name}</span>
                    <span className="text-gray-500">{formatCurrency(cat.expense)} ({pct.toFixed(1)}%)</span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#1A8A5C] rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <BottomNav />
    </div>
  );
}
