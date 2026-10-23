"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import { BottomNav } from "@/components/BottomNav";
import { formatCurrency } from "@/lib/utils";
import { Plus, Shield, Pencil, Trash2 } from "lucide-react";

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

export default function InsurancesPage() {
  const router = useRouter();
  const [items, setItems] = useState<Insurance[]>([]);
  const [loading, setLoading] = useState(true);

  async function fetchItems() {
    const res = await fetch("/api/insurances");
    if (res.ok) {
      const data = await res.json();
      setItems(data.items || []);
    }
    setLoading(false);
  }

  useEffect(() => {
    fetchItems();
  }, []);

  async function handleDelete(id: number) {
    if (!confirm("确定删除该保单？")) return;
    const res = await fetch(`/api/insurances/${id}`, { method: "DELETE" });
    if (res.ok) fetchItems();
  }

  const totalCoverage = items.reduce((s, i) => s + Number(i.coverage), 0);
  const totalCashValue = items.reduce((s, i) => s + Number(i.cashValue), 0);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-gray-500">加载中...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <PageHeader title="保险保单" backHref="/dashboard" />

      <div className="p-4 space-y-4">
        {/* Summary */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-card rounded-lg p-4 shadow-sm border-l-4 border-accent-purple">
            <div className="text-text-secondary text-xs">总保额</div>
            <div className="text-lg font-bold mt-1">{formatCurrency(totalCoverage)}</div>
            <div className="text-xs text-text-secondary mt-1">仅展示，不计入总资产</div>
          </div>
          <div className="bg-card rounded-lg p-4 shadow-sm border-l-4 border-success">
            <div className="text-text-secondary text-xs">现金价值</div>
            <div className="text-lg font-bold mt-1">{formatCurrency(totalCashValue)}</div>
            <div className="text-xs text-text-secondary mt-1">计入总资产</div>
          </div>
        </div>

        <Link
          href="/insurances/new"
          className="flex items-center justify-center gap-2 bg-primary text-white rounded-lg py-3 font-medium hover:bg-primary-light transition"
        >
          <Plus className="w-4 h-4" />
          新增保单
        </Link>

        {/* List */}
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.id} className="bg-card rounded-lg p-4 shadow-sm">
              <div className="flex items-start justify-between">
                <Link
                  href={`/insurances/${item.id}`}
                  className="flex items-center gap-3 cursor-pointer"
                >
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                    item.policyType === "protection" ? "bg-accent-purple/10 text-accent-purple" : "bg-success/10 text-success"
                  }`}>
                    <Shield className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-medium">{item.name}</div>
                    <div className="text-xs text-text-secondary">
                      {item.policyType === "protection" ? "保障型" : "储蓄型"}
                    </div>
                  </div>
                </Link>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => router.push(`/insurances/${item.id}`)}
                    className="p-2 text-text-secondary hover:text-primary transition"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(item.id)}
                    className="p-2 text-text-secondary hover:text-danger transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
                <div>
                  <span className="text-text-secondary text-xs">保额</span>
                  <div className="font-semibold">{formatCurrency(Number(item.coverage))}</div>
                </div>
                <div>
                  <span className="text-text-secondary text-xs">现金价值</span>
                  <div className="font-semibold">{formatCurrency(Number(item.cashValue))}</div>
                </div>
                <div>
                  <span className="text-text-secondary text-xs">保费</span>
                  <div>{formatCurrency(Number(item.premium))}</div>
                </div>
              </div>
              {item.nextDueDate && (
                <div className="mt-2 text-xs text-semantic-warning">
                  下次缴费：{new Date(item.nextDueDate).toLocaleDateString("zh-CN")}
                </div>
              )}
              {item.policyNo && (
                <div className="mt-1 text-xs text-text-secondary">保单号：{item.policyNo}</div>
              )}
            </div>
          ))}
          {items.length === 0 && (
            <div className="text-center py-12 text-text-secondary">
              暂无保单，点击上方按钮添加
            </div>
          )}
        </div>
      </div>

      <BottomNav />
    </div>
  );
}
