"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useParams } from "next/navigation";
import PageHeader from "@/components/PageHeader";
import { formatCurrency } from "@/lib/utils";
import { TrendingUp, TrendingDown, Trash2, Archive } from "lucide-react";

// echarts 仅客户端渲染
const NetValueChart = dynamic(
  () => import("./NetValueChart"),
  { ssr: false, loading: () => <div className="text-gray-400 text-sm py-6 text-center">图表加载中...</div> }
);

interface SeriesPoint {
  date: string;
  nav: number;
  normalized: number | null;
}

interface Item {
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

const PERIOD_LABELS: { key: "m1" | "m3" | "y1" | "ytd"; label: string }[] = [
  { key: "m1", label: "近1月" },
  { key: "m3", label: "近3月" },
  { key: "y1", label: "近1年" },
  { key: "ytd", label: "今年来" },
];

export default function InvestmentDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = parseInt(params.id as string);

  const [item, setItem] = useState<Item | null>(null);
  const [series, setSeries] = useState<SeriesPoint[]>([]);
  const [periods, setPeriods] = useState<Record<string, number | null>>({});
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState("");

  async function fetchData() {
    const res = await fetch(`/api/investments/${id}`);
    if (res.ok) {
      const data = await res.json();
      setItem(data.item);
      setSeries(data.series || []);
      setPeriods(data.periodReturns || {});
    }
    setLoading(false);
  }

  useEffect(() => {
    fetchData();
  }, [id]);

  // 拉取真实历史净值（AKShare 成立来全量），回填后曲线/周期收益即为真实数据
  async function handleSyncHistory() {
    setSyncing(true);
    setSyncMsg("");
    try {
      const res = await fetch(`/api/investments/${id}/nav-history`, { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setSyncMsg(`同步完成：共 ${data.total} 条，新增 ${data.added} 条`);
        await fetchData();
      } else {
        setSyncMsg(data.error || "同步失败");
      }
    } catch {
      setSyncMsg("同步失败，请稍后重试");
    }
    setSyncing(false);
  }

  // P2-3 修复：区分「归档」与「删除」入口，与账户页保持一致
  async function handleArchive() {
    if (
      !confirm(
        "确定归档该标的？\n归档后不再出现在列表中，历史净值记录全部保留。"
      )
    )
      return;
    await runDelete("?mode=archive", "归档");
  }

  async function handleDelete() {
    if (
      !confirm(
        "确定删除该标的？\n若存在净值历史，系统会自动改为归档（数据保留）；无净值才会真正删除。"
      )
    )
      return;
    await runDelete("", "删除");
  }

  async function runDelete(query: string, actionLabel: string) {
    const res = await fetch(`/api/investments/${id}${query}`, {
      method: "DELETE",
    });
    if (res.ok) {
      const data = await res.json();
      alert(data.message || `${actionLabel}成功`);
      router.push("/investments");
    } else {
      const data = await res.json();
      alert(data.error || `${actionLabel}失败`);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-gray-500">加载中...</div>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-gray-500">标的不存在</div>
      </div>
    );
  }

  const noData = item.stale === "none";
  const qty = Number(item.quantity);
  const cost = Number(item.costPrice);

  return (
    <div className="min-h-screen bg-gray-50 pb-8">
      <PageHeader title={item.name} backHref="/investments" />

      <div className="p-4 space-y-4">
        {/* Info card */}
        <div className="bg-white rounded-xl p-4 shadow-sm">
          <div className="flex justify-between items-start mb-3">
            <div>
              <div className="text-xs text-gray-500">{item.code} · {item.type} · {item.assetClass}</div>
              <div className="text-xs text-gray-500 mt-1">
                {noData ? (
                  <span className="text-gray-400">暂无有效净值，未计入总资产</span>
                ) : item.stale === "manual" ? (
                  <span className="text-amber-600">手动净值{item.manualOverride ? " · 自动行情暂停" : ""}</span>
                ) : (
                  <span className="text-teal-600">接受自动行情更新</span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={handleArchive}
                title="归档（保留净值历史）"
                className="text-primary p-2"
              >
                <Archive size={18} />
              </button>
              <button onClick={handleDelete} title="删除" className="text-red-500 p-2">
                <Trash2 size={18} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-xs text-gray-500">市值</div>
              <div className={`text-xl font-bold ${noData ? "text-gray-400" : ""}`}>
                {item.marketValue != null ? formatCurrency(item.marketValue) : "--"}
              </div>
            </div>
            <div>
              <div className="text-xs text-gray-500">盈亏</div>
              <div
                className={`text-xl font-bold flex items-center gap-1 ${
                  item.profit == null
                    ? "text-gray-400"
                    : item.profit >= 0
                    ? "text-[#D93026]"
                    : "text-[#1A8A5C]"
                }`}
              >
                {item.profit != null &&
                  (item.profit >= 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />)}
                {item.profit != null ? `${item.profit >= 0 ? "+" : ""}${formatCurrency(item.profit)}` : "--"}
              </div>
              <div
                className={`text-sm ${
                  item.profitRate == null
                    ? "text-gray-400"
                    : item.profitRate >= 0
                    ? "text-[#D93026]"
                    : "text-[#1A8A5C]"
                }`}
              >
                {item.profitRate != null ? `${item.profitRate >= 0 ? "+" : ""}${item.profitRate.toFixed(2)}%` : "--"}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 mt-4 text-center">
            <div className="bg-gray-50 rounded-lg p-2">
              <div className="text-xs text-gray-500">持仓</div>
              <div className="font-medium">{qty.toFixed(2)}</div>
            </div>
            <div className="bg-gray-50 rounded-lg p-2">
              <div className="text-xs text-gray-500">成本</div>
              <div className="font-medium">{formatCurrency(cost)}</div>
            </div>
            <div className="bg-gray-50 rounded-lg p-2">
              <div className="text-xs text-gray-500">最新净值</div>
              <div className="font-medium">
                {item.latestNetValue != null ? formatCurrency(Number(item.latestNetValue)) : "--（暂无数据）"}
              </div>
            </div>
          </div>
        </div>

        {/* 周期收益（仿 fundtool 10 周期涨跌的简化版） */}
        <div className="bg-white rounded-xl p-4 shadow-sm">
          <div className="font-medium mb-3">周期收益</div>
          <div className="grid grid-cols-4 gap-2 text-center">
            {PERIOD_LABELS.map(({ key, label }) => {
              const v = periods[key];
              return (
                <div key={key} className="bg-gray-50 rounded-lg p-2">
                  <div className="text-xs text-gray-500">{label}</div>
                  <div
                    className={`font-medium text-sm ${
                      v == null ? "text-gray-400" : v >= 0 ? "text-[#D93026]" : "text-[#1A8A5C]"
                    }`}
                  >
                    {v == null ? "--" : `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 净值曲线 + 历史净值同步 */}
        <div className="bg-white rounded-xl p-4 shadow-sm -mt-2">
          <div className="flex items-center justify-between mb-2">
            <div className="text-xs text-gray-500">
              净值曲线来自真实历史净值（数据源：AKShare/天天基金）
            </div>
            {["fund", "gold", "bond"].includes(item.type) && (
              <button
                onClick={handleSyncHistory}
                disabled={syncing}
                className="text-xs bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg px-3 py-1.5"
              >
                {syncing ? "同步中..." : "同步历史净值"}
              </button>
            )}
          </div>
          {syncMsg && <div className="text-xs text-gray-600 mb-2">{syncMsg}</div>}
        </div>
        <NetValueChart series={series} />
      </div>
    </div>
  );
}
