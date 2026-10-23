"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import { BottomNav } from "@/components/BottomNav";
import { formatCurrency } from "@/lib/utils";
import { Plus, CreditCard, Pencil, Trash2 } from "lucide-react";

interface Liability {
  id: number;
  name: string;
  liabilityType: string;
  principal: string;
  monthlyPayment: string;
  interestRate: string | null;
  nextDueDate: string | null;
}

export default function LiabilitiesPage() {
  const router = useRouter();
  const [items, setItems] = useState<Liability[]>([]);
  const [loading, setLoading] = useState(true);

  async function fetchItems() {
    const res = await fetch("/api/liabilities");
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
    if (!confirm("确定删除该负债？")) return;
    const res = await fetch(`/api/liabilities/${id}`, { method: "DELETE" });
    if (res.ok) fetchItems();
  }

  const totalPrincipal = items.reduce((s, i) => s + Number(i.principal), 0);
  const totalMonthly = items.reduce((s, i) => s + Number(i.monthlyPayment), 0);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-gray-500">加载中...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <PageHeader title="负债管理" backHref="/dashboard" />

      <div className="p-4 space-y-4">
        {/* Summary */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-card rounded-lg p-4 shadow-sm border-l-4 border-accent-orange">
            <div className="text-text-secondary text-xs">总负债</div>
            <div className="text-lg font-bold mt-1">{formatCurrency(totalPrincipal)}</div>
          </div>
          <div className="bg-card rounded-lg p-4 shadow-sm border-l-4 border-semantic-warning">
            <div className="text-text-secondary text-xs">月供合计</div>
            <div className="text-lg font-bold mt-1">{formatCurrency(totalMonthly)}</div>
          </div>
        </div>

        <Link
          href="/liabilities/new"
          className="flex items-center justify-center gap-2 bg-primary text-white rounded-lg py-3 font-medium hover:bg-primary-light transition"
        >
          <Plus className="w-4 h-4" />
          新增负债
        </Link>

        {/* List */}
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.id} className="bg-card rounded-lg p-4 shadow-sm">
              <div className="flex items-start justify-between">
                <Link
                  href={`/liabilities/${item.id}`}
                  className="flex items-center gap-3 cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-full bg-accent-orange/10 flex items-center justify-center text-accent-orange">
                    <CreditCard className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-medium">{item.name}</div>
                    <div className="text-xs text-text-secondary">{item.liabilityType}</div>
                  </div>
                </Link>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => router.push(`/liabilities/${item.id}`)}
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
                  <span className="text-text-secondary text-xs">剩余本金</span>
                  <div className="font-semibold">{formatCurrency(Number(item.principal))}</div>
                </div>
                <div>
                  <span className="text-text-secondary text-xs">月供</span>
                  <div>{formatCurrency(Number(item.monthlyPayment))}</div>
                </div>
                <div>
                  <span className="text-text-secondary text-xs">利率</span>
                  <div>{item.interestRate ? `${Number(item.interestRate).toFixed(2)}%` : "—"}</div>
                </div>
              </div>
              {item.nextDueDate && (
                <div className="mt-2 text-xs text-semantic-warning">
                  下次还款：{new Date(item.nextDueDate).toLocaleDateString("zh-CN")}
                </div>
              )}
            </div>
          ))}
          {items.length === 0 && (
            <div className="text-center py-12 text-text-secondary">
              暂无负债，点击上方按钮添加
            </div>
          )}
        </div>
      </div>

      <BottomNav />
    </div>
  );
}
