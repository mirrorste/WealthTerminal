"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import { BottomNav } from "@/components/BottomNav";
import { formatCurrency } from "@/lib/utils";
import { TrendingUp, TrendingDown, Plus, RefreshCw, ArrowUp, ArrowDown } from "lucide-react";

interface InvestmentItem {
  id: number;
  code: string;
  name: string;
  type: string;
  assetClass: string;
  quantity: string;
  costPrice: string;
  manualOverride: boolean;
  latestNetValue: string | null;
  latestPriceDate: string | null;
  source: string | null;
  priceSource: "netvalue" | "market" | "none";
  stale: "manual" | "none" | "fresh";
  marketValue: number | null;
  costTotal: number;
  profit: number | null;
  profitRate: number | null;
}

interface Summary {
  count: number;
  valuedCount: number;
  totalMarketValue: number | null;
  totalCost: number | null;
  totalProfit: number | null;
  totalProfitRate: number | null;
}

type SortKey = "marketValue" | "profit" | "profitRate";

const SORT_LABELS: Record<SortKey, string> = {
  marketValue: "市值",
  profit: "盈亏",
  profitRate: "盈亏率",
};

const TYPE_LABELS: Record<string, string> = {
  fund: "基金",
  gold: "黄金",
  bond: "债券",
  "bank理财": "银行理财",
};

export default function InvestmentsPage() {
  const router = useRouter();
  const [items, setItems] = useState<InvestmentItem[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  // 默认降序（值大的在前）
  const [sortAsc, setSortAsc] = useState(false);
  // 标的类型筛选（按 type 字段：fund/gold/bond/bank理财）
  const [typeFilter, setTypeFilter] = useState<string | null>(null);

  async function fetchItems() {
    const res = await fetch("/api/investments");
    if (res.ok) {
      const data = await res.json();
      setItems(data.items || []);
      setSummary(data.summary || null);
    }
    setLoading(false);
  }

  useEffect(() => {
    fetchItems();
  }, []);

  async function handleSync() {
    setSyncing(true);
    setSyncResult(null);
    const res = await fetch("/api/market/sync", { method: "POST" });
    const data = await res.json();
    setSyncing(false);
    if (data.success) {
      setSyncResult(`更新 ${data.updated}/${data.total} 个标的`);
      fetchItems();
    } else {
      setSyncResult(`同步失败: ${data.error || "未知错误"}`);
    }
  }

  function handleSort(key: SortKey) {
    if (sortKey !== key) {
      setSortKey(key);
      setSortAsc(false); // 首次点击降序（值大的在前）
    } else {
      setSortAsc((v) => !v);
    }
  }

  // 按类型筛选（排序前先过滤，空类型归入「其他」）
  const filteredItems = useMemo(() => {
    if (!typeFilter) return items;
    return items.filter((i) => (i.type || "其他") === typeFilter);
  }, [items, typeFilter]);

  // 排序：无现价（marketValue=null）的行恒沉底
  const sortedItems = useMemo(() => {
    if (!sortKey) return filteredItems;
    return [...filteredItems].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      return sortAsc ? av - bv : bv - av;
    });
  }, [filteredItems, sortKey, sortAsc]);

  // 当前列表中出现的类型（含数量），用于分类筛选栏
  const typeOptions = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const i of items) {
      const t = i.type || "其他";
      counts[t] = (counts[t] || 0) + 1;
    }
    return Object.entries(counts).map(([t, n]) => ({
      type: t,
      label: TYPE_LABELS[t] || t,
      count: n,
    }));
  }, [items]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-gray-500">加载中...</div>
      </div>
    );
  }

  const s = summary;
  const excluded = s ? s.count - s.valuedCount : 0;

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <PageHeader title="投资标的" backHref="/dashboard" />

      <div className="p-4 space-y-4">
        {/* Summary cards（4 张，仿 fundtool） */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white rounded-xl p-4 shadow-sm">
            <div className="text-xs text-gray-500 mb-1">总市值</div>
            <div className="text-lg font-bold">{s?.totalMarketValue != null ? formatCurrency(s.totalMarketValue) : "--"}</div>
          </div>
          <div className="bg-white rounded-xl p-4 shadow-sm">
            <div className="text-xs text-gray-500 mb-1">总成本</div>
            <div className="text-lg font-bold">{s?.totalCost != null ? formatCurrency(s.totalCost) : "--"}</div>
          </div>
          <div className="bg-white rounded-xl p-4 shadow-sm">
            <div className="text-xs text-gray-500 mb-1">总盈亏</div>
            <div className={`text-lg font-bold ${s?.totalProfit != null && s.totalProfit >= 0 ? "text-[#D93026]" : "text-[#1A8A5C]"}`}>
              {s?.totalProfit != null ? `${s.totalProfit >= 0 ? "+" : ""}${formatCurrency(s.totalProfit)}` : "--"}
            </div>
          </div>
          <div className="bg-white rounded-xl p-4 shadow-sm">
            <div className="text-xs text-gray-500 mb-1">总收益率</div>
            <div className={`text-lg font-bold ${s?.totalProfitRate != null && s.totalProfitRate >= 0 ? "text-[#D93026]" : "text-[#1A8A5C]"}`}>
              {s?.totalProfitRate != null ? `${s.totalProfitRate >= 0 ? "+" : ""}${s.totalProfitRate.toFixed(2)}%` : "--"}
            </div>
          </div>
        </div>
        {excluded > 0 && (
          <div className="text-xs text-gray-400 px-1">
            {excluded} 项无有效净值数据，未计入以上汇总
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-3">
          <button
            onClick={() => router.push("/investments/new")}
            className="flex-1 bg-blue-600 text-white rounded-lg py-3 flex items-center justify-center gap-2"
          >
            <Plus size={18} />
            新增标的
          </button>
          <button
            onClick={handleSync}
            disabled={syncing}
            className="flex-1 bg-white border border-gray-200 text-gray-700 rounded-lg py-3 flex items-center justify-center gap-2"
          >
            <RefreshCw size={18} className={syncing ? "animate-spin" : ""} />
            {syncing ? "同步中" : "更新行情"}
          </button>
        </div>

        {syncResult && (
          <div className="text-sm text-gray-600 bg-blue-50 rounded-lg p-3">
            {syncResult}
          </div>
        )}

        {/* 分类筛选栏（按标的类型） */}
        {typeOptions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-gray-400 text-xs">分类</span>
            <button
              onClick={() => setTypeFilter(null)}
              className={`px-3 py-1 rounded-full border text-xs ${
                !typeFilter
                  ? "bg-gray-700 text-white border-gray-700"
                  : "bg-white text-gray-600 border-gray-200"
              }`}
            >
              全部
            </button>
            {typeOptions.map((t) => (
              <button
                key={t.type}
                onClick={() => setTypeFilter(typeFilter === t.type ? null : t.type)}
                className={`px-3 py-1 rounded-full border text-xs ${
                  typeFilter === t.type
                    ? "bg-gray-700 text-white border-gray-700"
                    : "bg-white text-gray-600 border-gray-200"
                }`}
              >
                {t.label}
                <span className="ml-1 opacity-60">{t.count}</span>
              </button>
            ))}
          </div>
        )}

        {/* 排序栏 */}
        {items.length > 1 && (
          <div className="flex items-center gap-2 text-sm">
            <span className="text-gray-400 text-xs">排序</span>
            {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
              <button
                key={key}
                onClick={() => handleSort(key)}
                className={`flex items-center gap-1 px-3 py-1 rounded-full border text-xs ${
                  sortKey === key
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-white text-gray-600 border-gray-200"
                }`}
              >
                {SORT_LABELS[key]}
                {sortKey === key &&
                  (sortAsc ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
              </button>
            ))}
            {sortKey && (
              <button
                onClick={() => setSortKey(null)}
                className="text-xs text-gray-400 underline"
              >
                取消
              </button>
            )}
          </div>
        )}

        {/* Investment list */}
        <div className="space-y-3">
          {items.length === 0 && (
            <div className="text-center text-gray-400 py-12">暂无投资标的</div>
          )}
          {items.length > 0 && sortedItems.length === 0 && (
            <div className="text-center text-gray-400 py-12">
              该分类下暂无标的
            </div>
          )}
          {sortedItems.map((item) => {
            const noData = item.stale === "none";
            return (
              <Link
                key={item.id}
                href={`/investments/${item.id}`}
                className="block bg-white rounded-xl p-4 shadow-sm"
              >
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <div className="font-semibold">{item.name}</div>
                    <div className="text-xs text-gray-500">
                      {item.code} · {item.type} · {item.assetClass}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {item.source === "manual" && (
                      <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">
                        手动
                      </span>
                    )}
                    {item.source === "api" && (
                      <span className="text-xs bg-teal-100 text-teal-700 px-2 py-0.5 rounded-full">
                        自动
                      </span>
                    )}
                    {noData && (
                      <span className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">
                        暂无数据
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex justify-between items-end">
                  <div>
                    <div className="text-sm text-gray-500">
                      持仓 {Number(item.quantity).toFixed(2)} · 成本 {formatCurrency(Number(item.costPrice))}
                    </div>
                    <div className="text-sm text-gray-500">
                      {noData
                        ? "净值 --（无有效净值，未计入汇总）"
                        : `净值 ${item.latestNetValue != null ? formatCurrency(Number(item.latestNetValue)) : "-"}${
                            item.stale === "manual" ? " · 手动净值" : ""
                          }`}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`font-bold ${noData ? "text-gray-400" : ""}`}>
                      {item.marketValue != null ? formatCurrency(item.marketValue) : "--"}
                    </div>
                    <div
                      className={`text-sm flex items-center justify-end gap-1 ${
                        item.profit == null
                          ? "text-gray-400"
                          : item.profit >= 0
                          ? "text-[#D93026]"
                          : "text-[#1A8A5C]"
                      }`}
                    >
                      {item.profit != null &&
                        (item.profit >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />)}
                      {item.profit != null && item.profitRate != null
                        ? `${item.profit >= 0 ? "+" : ""}${formatCurrency(item.profit)} (${item.profitRate.toFixed(2)}%)`
                        : "盈亏 --"}
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      <BottomNav />
    </div>
  );
}
