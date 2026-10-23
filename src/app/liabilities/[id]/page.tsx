"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import PageHeader from "@/components/PageHeader";
import { BottomNav } from "@/components/BottomNav";

interface Liability {
  id: number;
  name: string;
  liabilityType: string;
  principal: string;
  monthlyPayment: string;
  interestRate: string | null;
  nextDueDate: string | null;
}

export default function EditLiabilityPage() {
  const router = useRouter();
  const params = useParams();
  const id = parseInt(params.id as string);
  const [loading, setLoading] = useState(false);
  const [item, setItem] = useState<Liability | null>(null);
  const [form, setForm] = useState({
    name: "",
    liabilityType: "房贷",
    principal: "",
    monthlyPayment: "",
    interestRate: "",
    nextDueDate: "",
  });

  useEffect(() => {
    fetch(`/api/liabilities/${id}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.item) {
          setItem(data.item);
          setForm({
            name: data.item.name,
            liabilityType: data.item.liabilityType,
            principal: String(data.item.principal),
            monthlyPayment: String(data.item.monthlyPayment),
            interestRate: data.item.interestRate ? String(data.item.interestRate) : "",
            nextDueDate: data.item.nextDueDate ? data.item.nextDueDate.slice(0, 10) : "",
          });
        }
      });
  }, [id]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const res = await fetch(`/api/liabilities/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setLoading(false);
    if (res.ok) {
      router.push("/liabilities");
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
      <PageHeader title="编辑负债" backHref="/liabilities" />

      <form onSubmit={handleSubmit} className="p-4 space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">负债名称</label>
          <input
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">负债类型</label>
          <select
            value={form.liabilityType}
            onChange={(e) => setForm({ ...form, liabilityType: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="房贷">房贷</option>
            <option value="车贷">车贷</option>
            <option value="消费贷">消费贷</option>
            <option value="其他">其他</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">剩余本金</label>
          <input
            type="number"
            step="0.01"
            value={form.principal}
            onChange={(e) => setForm({ ...form, principal: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">月供</label>
          <input
            type="number"
            step="0.01"
            value={form.monthlyPayment}
            onChange={(e) => setForm({ ...form, monthlyPayment: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">年利率 (%)</label>
          <input
            type="number"
            step="0.01"
            value={form.interestRate}
            onChange={(e) => setForm({ ...form, interestRate: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">下次还款日</label>
          <input
            type="date"
            value={form.nextDueDate}
            onChange={(e) => setForm({ ...form, nextDueDate: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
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
