"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import PageHeader from "@/components/PageHeader";
import { BottomNav } from "@/components/BottomNav";

export default function NewPhysicalAssetPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: "",
    assetType: "房产",
    purchaseCost: "",
    valuation: "",
    description: "",
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const res = await fetch("/api/physical-assets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setLoading(false);
    if (res.ok) {
      router.push("/physical-assets");
    } else {
      const data = await res.json();
      alert(data.error || "创建失败");
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <PageHeader title="新增实物资产" backHref="/physical-assets" />

      <form onSubmit={handleSubmit} className="p-4 space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">资产名称 *</label>
          <input
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            placeholder="如：自住房"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">资产类型 *</label>
          <select
            value={form.assetType}
            onChange={(e) => setForm({ ...form, assetType: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="房产">房产</option>
            <option value="车辆">车辆</option>
            <option value="贵重物品">贵重物品</option>
            <option value="其他">其他</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">购买成本</label>
          <input
            type="number"
            step="0.01"
            value={form.purchaseCost}
            onChange={(e) => setForm({ ...form, purchaseCost: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            placeholder="0.00"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">当前估值</label>
          <input
            type="number"
            step="0.01"
            value={form.valuation}
            onChange={(e) => setForm({ ...form, valuation: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            placeholder="0.00"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">备注</label>
          <textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            rows={3}
            placeholder="可选"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-primary text-white rounded-lg py-3 font-medium hover:bg-primary-light transition disabled:opacity-50"
        >
          {loading ? "保存中..." : "保存"}
        </button>
      </form>

      <BottomNav />
    </div>
  );
}
