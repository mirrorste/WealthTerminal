"use client";

import { useState } from "react";
import PageHeader from "@/components/PageHeader";
import { BottomNav } from "@/components/BottomNav";
import { FileSpreadsheet, Download, Shield } from "lucide-react";

export default function ExportPage() {
  const [loading, setLoading] = useState(false);

  const handleExport = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/export/excel");
      if (!res.ok) throw new Error("导出失败");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `wealth-terminal-export-${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (e: any) {
      alert(e.message || "导出失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen pb-20 md:pb-0 bg-page">
      <PageHeader title="Excel 导出" backHref="/more" />
      <main className="max-w-lg mx-auto px-4 py-6 space-y-4">
        <div className="bg-card rounded-lg p-6 shadow-sm text-center">
          <FileSpreadsheet className="w-12 h-12 text-primary mx-auto mb-3" />
          <h2 className="text-lg font-bold mb-1">全量台账导出</h2>
          <p className="text-sm text-text-secondary mb-4">
            导出现金账户、流水、投资标的、净值历史、实物资产、保单、负债全部数据
          </p>
          <button
            onClick={handleExport}
            disabled={loading}
            className="inline-flex items-center gap-2 h-11 px-6 bg-primary text-white rounded-md font-medium hover:bg-primary-light disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {loading ? "导出中..." : "立即导出"}
          </button>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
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
