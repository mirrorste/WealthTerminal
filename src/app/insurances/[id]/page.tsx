"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import PageHeader from "@/components/PageHeader";
import { BottomNav } from "@/components/BottomNav";

interface Insurance {
  id: number;
  name: string;
  policyType: string;
  coverage: string;
  cashValue: string;
  premium: string;
  nextDueDate: string | null;
  policyNo: string | null;
}

export default function EditInsurancePage() {
  const router = useRouter();
  const params = useParams();
  const id = parseInt(params.id as string);
  const [loading, setLoading] = useState(false);
  const [item, setItem] = useState<Insurance | null>(null);
  const [form, setForm] = useState({
    name: "",
    policyType: "protection",
    coverage: "",
    cashValue: "",
    premium: "",
    nextDueDate: "",
    policyNo: "",
  });

  useEffect(() => {
    fetch(`/api/insurances/${id}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.item) {
          setItem(data.item);
          setForm({
            name: data.item.name,
            policyType: data.item.policyType,
            coverage: String(data.item.coverage),
            cashValue: String(data.item.cashValue),
            premium: String(data.item.premium),
            nextDueDate: data.item.nextDueDate ? data.item.nextDueDate.slice(0, 10) : "",
            policyNo: data.item.policyNo || "",
          });
        }
      });
  }, [id]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const res = await fetch(`/api/insurances/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setLoading(false);
    if (res.ok) {
      router.push("/insurances");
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
      <PageHeader title="编辑保单" backHref="/insurances" />

      <form onSubmit={handleSubmit} className="p-4 space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">保单名称</label>
          <input
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">保单类型</label>
          <select
            value={form.policyType}
            onChange={(e) => setForm({ ...form, policyType: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="protection">保障型</option>
            <option value="savings">储蓄型</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">保额</label>
          <input
            type="number"
            step="0.01"
            value={form.coverage}
            onChange={(e) => setForm({ ...form, coverage: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">现金价值</label>
          <input
            type="number"
            step="0.01"
            value={form.cashValue}
            onChange={(e) => setForm({ ...form, cashValue: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">保费</label>
          <input
            type="number"
            step="0.01"
            value={form.premium}
            onChange={(e) => setForm({ ...form, premium: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">下次缴费日</label>
          <input
            type="date"
            value={form.nextDueDate}
            onChange={(e) => setForm({ ...form, nextDueDate: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">保单号</label>
          <input
            type="text"
            value={form.policyNo}
            onChange={(e) => setForm({ ...form, policyNo: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            placeholder="修改后将重新脱敏存储"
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
