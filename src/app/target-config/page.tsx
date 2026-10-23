"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import { BottomNav } from "@/components/BottomNav";
import { Plus, Trash2, AlertTriangle, Target } from "lucide-react";

interface TargetConfig {
  id: number;
  assetClass: string;
  targetPercent: number;
}

interface Deviation {
  assetClass: string;
  actualPercent: number;
  targetPercent: number;
  deviation: number;
  exceedsThreshold: boolean;
}

export default function TargetConfigPage() {
  const [configs, setConfigs] = useState<TargetConfig[]>([]);
  const [deviations, setDeviations] = useState<Deviation[]>([]);
  const [loading, setLoading] = useState(true);
  const [assetClass, setAssetClass] = useState("");
  const [targetPercent, setTargetPercent] = useState("");
  const [error, setError] = useState("");

  async function fetchData() {
    setLoading(true);
    const [cfgRes, dashRes] = await Promise.all([
      fetch("/api/target-config"),
      fetch("/api/dashboard"),
    ]);
    if (cfgRes.ok) {
      const data = await cfgRes.json();
      setConfigs(data.configs || []);
    }
    if (dashRes.ok) {
      const data = await dashRes.json();
      setDeviations(data.deviations || []);
    }
    setLoading(false);
  }

  useEffect(() => {
    fetchData();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const tp = parseFloat(targetPercent);
    if (!assetClass || isNaN(tp) || tp < 0 || tp > 100) {
      setError("请输入有效的资产大类和 0~100 的目标占比");
      return;
    }
    const res = await fetch("/api/target-config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assetClass, targetPercent: tp }),
    });
    if (res.ok) {
      setAssetClass("");
      setTargetPercent("");
      fetchData();
    } else {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "保存失败");
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("确定删除该目标配置？")) return;
    const res = await fetch(`/api/target-config?id=${id}`, { method: "DELETE" });
    if (res.ok) fetchData();
  }

  const totalTarget = configs.reduce((s, c) => s + Number(c.targetPercent), 0);

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <PageHeader title="目标配置与再平衡" backHref="/dashboard" />

      <div className="p-4 space-y-4">
        {/* 再平衡提醒 */}
        {deviations.filter((d) => d.exceedsThreshold).length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
            <div className="flex items-center gap-2 text-amber-700 font-bold mb-2">
              <AlertTriangle className="w-5 h-5" />
              再平衡提醒
            </div>
            <div className="space-y-2">
              {deviations
                .filter((d) => d.exceedsThreshold)
                .map((d) => (
                  <div key={d.assetClass} className="text-sm text-amber-800">
                    <span className="font-semibold">{d.assetClass}</span>：实际 {d.actualPercent.toFixed(1)}% / 目标 {d.targetPercent.toFixed(1)}%（偏离 {d.deviation.toFixed(1)}%）
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* 偏离度列表 */}
        {deviations.length > 0 && (
          <div className="bg-white rounded-lg shadow-sm p-4">
            <h2 className="font-bold mb-3 flex items-center gap-2">
              <Target className="w-4 h-4 text-primary" />
              当前偏离度
            </h2>
            <div className="space-y-2">
              {deviations.map((d) => (
                <div
                  key={d.assetClass}
                  className={`flex items-center justify-between p-2 rounded ${
                    d.exceedsThreshold ? "bg-red-50" : "bg-gray-50"
                  }`}
                >
                  <div className="text-sm">
                    <span className="font-medium">{d.assetClass}</span>
                    <span className="text-text-secondary text-xs ml-2">
                      目标 {d.targetPercent.toFixed(1)}%
                    </span>
                  </div>
                  <div className="text-right">
                    <div className={`text-sm font-bold ${d.exceedsThreshold ? "text-danger" : ""}`}>
                      {d.actualPercent.toFixed(1)}%
                    </div>
                    <div className="text-xs text-text-secondary">
                      偏离 {d.deviation.toFixed(1)}%
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 目标配置表单 */}
        <div className="bg-white rounded-lg shadow-sm p-4">
          <h2 className="font-bold mb-3">新增/修改目标配置</h2>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="block text-sm text-text-secondary mb-1">资产大类</label>
              <input
                type="text"
                value={assetClass}
                onChange={(e) => setAssetClass(e.target.value)}
                placeholder="如：现金、权益类、固收类、商品等"
                className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                required
              />
            </div>
            <div>
              <label className="block text-sm text-text-secondary mb-1">目标占比 (%)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={targetPercent}
                onChange={(e) => setTargetPercent(e.target.value)}
                placeholder="0 ~ 100"
                className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                required
              />
            </div>
            {error && <div className="text-sm text-danger">{error}</div>}
            <button
              type="submit"
              className="flex items-center justify-center gap-2 w-full bg-primary text-white rounded-lg py-2.5 font-medium hover:bg-primary-light transition"
            >
              <Plus className="w-4 h-4" />
              保存配置
            </button>
          </form>
        </div>

        {/* 现有配置列表 */}
        <div className="bg-white rounded-lg shadow-sm p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-bold">现有配置</h2>
            <span className={`text-xs ${Math.abs(totalTarget - 100) < 0.1 ? "text-success" : "text-warning"}`}>
              合计 {totalTarget.toFixed(1)}%
            </span>
          </div>
          {configs.length === 0 ? (
            <div className="text-center py-6 text-text-secondary text-sm">
              暂无目标配置，请在上方添加
            </div>
          ) : (
            <div className="space-y-2">
              {configs.map((cfg) => (
                <div
                  key={cfg.id}
                  className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                >
                  <div>
                    <div className="font-medium text-sm">{cfg.assetClass}</div>
                    <div className="text-xs text-text-secondary">
                      目标 {Number(cfg.targetPercent).toFixed(1)}%
                    </div>
                  </div>
                  <button
                    onClick={() => handleDelete(cfg.id)}
                    className="p-2 text-text-secondary hover:text-danger transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <BottomNav />
    </div>
  );
}
