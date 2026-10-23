"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import { BottomNav } from "@/components/BottomNav";
import { formatCurrency } from "@/lib/utils";
import { Plus, Home, Car, Gem, Pencil, Trash2 } from "lucide-react";

interface PhysicalAsset {
  id: number;
  name: string;
  assetType: string;
  purchaseCost: string;
  valuation: string;
  description: string | null;
}

export default function PhysicalAssetsPage() {
  const router = useRouter();
  const [items, setItems] = useState<PhysicalAsset[]>([]);
  const [loading, setLoading] = useState(true);

  async function fetchItems() {
    const res = await fetch("/api/physical-assets");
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
    if (!confirm("确定删除该实物资产？")) return;
    const res = await fetch(`/api/physical-assets/${id}`, { method: "DELETE" });
    if (res.ok) fetchItems();
  }

  const totalValuation = items.reduce((s, i) => s + Number(i.valuation), 0);
  const totalCost = items.reduce((s, i) => s + Number(i.purchaseCost), 0);

  const iconMap: Record<string, React.ReactNode> = {
    房产: <Home className="w-5 h-5" />,
    车辆: <Car className="w-5 h-5" />,
    贵重物品: <Gem className="w-5 h-5" />,
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-gray-500">加载中...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <PageHeader title="实物资产" backHref="/dashboard" />

      <div className="p-4 space-y-4">
        {/* Summary */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-card rounded-lg p-4 shadow-sm border-l-4 border-accent-teal">
            <div className="text-text-secondary text-xs">当前估值</div>
            <div className="text-lg font-bold mt-1">{formatCurrency(totalValuation)}</div>
          </div>
          <div className="bg-card rounded-lg p-4 shadow-sm border-l-4 border-primary">
            <div className="text-text-secondary text-xs">购买成本</div>
            <div className="text-lg font-bold mt-1">{formatCurrency(totalCost)}</div>
          </div>
        </div>

        <Link
          href="/physical-assets/new"
          className="flex items-center justify-center gap-2 bg-primary text-white rounded-lg py-3 font-medium hover:bg-primary-light transition"
        >
          <Plus className="w-4 h-4" />
          新增实物资产
        </Link>

        {/* List */}
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.id} className="bg-card rounded-lg p-4 shadow-sm">
              <div className="flex items-start justify-between">
                <Link
                  href={`/physical-assets/${item.id}`}
                  className="flex items-center gap-3 cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-full bg-accent-teal/10 flex items-center justify-center text-accent-teal">
                    {iconMap[item.assetType] || <Gem className="w-5 h-5" />}
                  </div>
                  <div>
                    <div className="font-medium">{item.name}</div>
                    <div className="text-xs text-text-secondary">{item.assetType}</div>
                  </div>
                </Link>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => router.push(`/physical-assets/${item.id}`)}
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
              <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <div>
                  <span className="text-text-secondary text-xs">估值</span>
                  <div className="font-semibold">{formatCurrency(Number(item.valuation))}</div>
                </div>
                <div>
                  <span className="text-text-secondary text-xs">成本</span>
                  <div>{formatCurrency(Number(item.purchaseCost))}</div>
                </div>
              </div>
              {item.description && (
                <div className="mt-2 text-xs text-text-secondary">{item.description}</div>
              )}
            </div>
          ))}
          {items.length === 0 && (
            <div className="text-center py-12 text-text-secondary">
              暂无实物资产，点击上方按钮添加
            </div>
          )}
        </div>
      </div>

      <BottomNav />
    </div>
  );
}
