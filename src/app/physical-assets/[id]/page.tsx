"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import PageHeader from "@/components/PageHeader";
import { BottomNav } from "@/components/BottomNav";

interface PhysicalAsset {
  id: number;
  name: string;
  assetType: string;
  purchaseCost: string;
  valuation: string;
  description: string | null;
}

export default function EditPhysicalAssetPage() {
  const router = useRouter();
  const params = useParams();
  const id = parseInt(params.id as string);
  const [loading, setLoading] = useState(false);
  const [item, setItem] = useState<PhysicalAsset | null>(null);
  const [form, setForm] = useState({
    name: "",
    assetType: "房产",
    purchaseCost: "",
    valuation: "",
    description: "",
  });

  useEffect(() => {
    fetch(`/api/physical-assets/${id}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.item) {
          setItem(data.item);
          setForm({
            name: data.item.name,
            assetType: data.item.assetType,
            purchaseCost: String(data.item.purchaseCost),
            valuation: String(data.item.valuation),
            description: data.item.description || "",
          });
        }
      });
  }, [id]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const res = await fetch(`/api/physical-assets/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setLoading(false);
    if (res.ok) {
      router.push("/physical-assets");
    } else {
      const data = await res.json();
      alert(data.error || "更新失败");
    }
  }

  if (!item) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-gray-500">加载中...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <PageHeader title="编辑实物资产" backHref="/physical-assets" />

      <form onSubmit={handleSubmit} className="p-4 space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">资产名称</label>
          <input
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">资产类型</label>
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
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">备注</label>
          <textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            rows={3}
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
