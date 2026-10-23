"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import PageHeader from "@/components/PageHeader";
import { BottomNav } from "@/components/BottomNav";

export default function NewInsurancePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: "",
    policyType: "protection",
    coverage: "",
    cashValue: "",
    premium: "",
    nextDueDate: "",
    policyNo: "",
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const res = await fetch("/api/insurances", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setLoading(false);
    if (res.ok) {
      router.push("/insurances");
    } else {
      const data = await res.json();
      alert(data.error || "创建失败");
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <PageHeader title="新增保单" backHref="/insurances" />

      <form onSubmit={handleSubmit} className="p-4 space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">保单名称 *</label>
          <input
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            placeholder="如：重疾险"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">保单类型 *</label>
          <select
            value={form.policyType}
            onChange={(e) => setForm({ ...form, policyType: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="protection">保障型（保额不计入总资产）</option>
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
            placeholder="0.00"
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
            placeholder="0.00（计入总资产）"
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
            placeholder="0.00"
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
            placeholder="仅存储后4位用于展示"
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
