"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import PageHeader from "@/components/PageHeader";
import { BottomNav } from "@/components/BottomNav";
import { formatDateTime } from "@/lib/utils";

interface HistoryItem {
  id: number;
  tableName: string;
  recordId: number;
  action: string;
  summary: string | null;
  changedAt: string;
}

const MODULE_OPTIONS = [
  { value: "", label: "全部模块" },
  { value: "cash_account", label: "现金账户" },
  { value: "cash_transaction", label: "收支流水" },
  { value: "investment_item", label: "投资标的" },
  { value: "investment_net_value_history", label: "净值历史" },
  { value: "physical_asset", label: "实物资产" },
  { value: "insurance", label: "保单" },
  { value: "liability", label: "负债" },
  { value: "asset_target_config", label: "目标配置" },
];

const PAGE_SIZE = 20;

function HistoryContent() {
  const searchParams = useSearchParams();
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [moduleFilter, setModuleFilter] = useState(searchParams.get("module") || "");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  const fetchHistory = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (moduleFilter) params.set("module", moduleFilter);
      if (startDate) params.set("start", startDate);
      if (endDate) params.set("end", endDate);
      params.set("page", String(page));
      params.set("pageSize", String(PAGE_SIZE));

      const res = await fetch(`/api/history?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
        setTotal(data.total || 0);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, [moduleFilter, startDate, endDate, page]);

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <main className="max-w-4xl mx-auto px-4 py-6 space-y-4">
      {/* 筛选 */}
      <div className="bg-card rounded-lg p-4 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <select
            value={moduleFilter}
            onChange={(e) => { setModuleFilter(e.target.value); setPage(1); }}
            className="h-10 px-3 border border-divider rounded-md text-sm focus:outline-none focus:border-primary-light"
          >
            {MODULE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <input
            type="date"
            value={startDate}
            onChange={(e) => { setStartDate(e.target.value); setPage(1); }}
            className="h-10 px-3 border border-divider rounded-md text-sm focus:outline-none focus:border-primary-light"
            placeholder="开始日期"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => { setEndDate(e.target.value); setPage(1); }}
            className="h-10 px-3 border border-divider rounded-md text-sm focus:outline-none focus:border-primary-light"
            placeholder="结束日期"
          />
        </div>
        <div className="text-xs text-text-secondary">
          共 {total} 条记录，只读不可删改
        </div>
      </div>

      {/* 列表 */}
      {loading ? (
        <div className="text-center py-8 text-text-secondary">加载中...</div>
      ) : items.length === 0 ? (
        <div className="bg-card rounded-lg p-8 text-center text-text-secondary">
          <div className="text-4xl mb-2">📜</div>
          <div>没有变更记录</div>
        </div>
      ) : (
        <div className="bg-card rounded-lg shadow-sm divide-y divide-divider">
          {items.map((h) => (
            <div key={h.id} className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className={`text-xs px-2 py-0.5 rounded ${
                      h.action === "CREATE"
                        ? "bg-semantic-success/10 text-semantic-success"
                        : h.action === "DELETE"
                        ? "bg-semantic-danger/10 text-semantic-danger"
                        : "bg-primary/10 text-primary"
                    }`}
                  >
                    {h.action}
                  </span>
                  <span className="text-xs text-text-secondary">
                    {h.tableName} #{h.recordId}
                  </span>
                </div>
                <div className="text-xs text-text-tertiary">
                  {formatDateTime(h.changedAt)}
                </div>
              </div>
              {h.summary && (
                <div className="text-sm text-text-primary mt-2">{h.summary}</div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 分页 */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="h-9 px-3 border border-divider rounded-md text-sm disabled:opacity-50"
          >
            上一页
          </button>
          <span className="text-sm text-text-secondary">
            {page} / {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="h-9 px-3 border border-divider rounded-md text-sm disabled:opacity-50"
          >
            下一页
          </button>
        </div>
      )}
    </main>
  );
}

export default function HistoryPage() {
  return (
    <div className="min-h-screen pb-20 md:pb-0 bg-page">
      <PageHeader title="变更历史" backHref="/more" />
      <Suspense fallback={<main className="max-w-4xl mx-auto px-4 py-6"><div className="text-center py-8 text-text-secondary">加载中...</div></main>}>
        <HistoryContent />
      </Suspense>
      <BottomNav />
    </div>
  );
}
