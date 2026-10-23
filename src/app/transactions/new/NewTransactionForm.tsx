"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { DEFAULT_CATEGORIES } from "@/lib/constants";

interface Account {
  id: number;
  name: string;
}

export default function NewTransactionForm({ accounts }: { accounts: Account[] }) {
  const router = useRouter();
  const [accountId, setAccountId] = useState(accounts[0]?.id?.toString() || "");
  const [type, setType] = useState<"expense" | "income">("expense");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const categories = type === "expense" ? DEFAULT_CATEGORIES.expense : DEFAULT_CATEGORIES.income;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!accountId) {
      setError("请选择账户");
      return;
    }
    if (!amount || parseFloat(amount) <= 0) {
      setError("请输入有效金额");
      return;
    }
    if (!category) {
      setError("请选择分类");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: parseInt(accountId),
          amount: parseFloat(amount),
          type,
          category,
          transactionDate: date,
          description: description || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "保存失败");
        return;
      }
      router.push(`/accounts/${accountId}`);
      router.refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="bg-card rounded-lg p-6 shadow-sm space-y-4">
      {/* 类型切换 */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => { setType("expense"); setCategory(""); }}
          className={`h-12 rounded-md font-medium transition ${
            type === "expense"
              ? "bg-semantic-fall text-white"
              : "bg-page text-text-secondary"
          }`}
        >
          支出
        </button>
        <button
          type="button"
          onClick={() => { setType("income"); setCategory(""); }}
          className={`h-12 rounded-md font-medium transition ${
            type === "income"
              ? "bg-semantic-rise text-white"
              : "bg-page text-text-secondary"
          }`}
        >
          收入
        </button>
      </div>

      {/* 金额输入 */}
      <div>
        <label className="block text-sm font-medium mb-2">金额</label>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary text-lg">¥</span>
          <input
            type="number"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            inputMode="decimal"
            className="w-full h-14 pl-8 pr-3 border-2 border-divider rounded-md text-2xl font-bold text-right focus:border-primary-light focus:outline-none"
            autoFocus
          />
        </div>
      </div>

      {/* 账户选择 */}
      <div>
        <label className="block text-sm font-medium mb-2">账户</label>
        <select
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
          className="w-full h-11 px-3 border border-divider rounded-md focus:outline-none focus:border-primary-light"
        >
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>

      {/* 分类选择 */}
      <div>
        <label className="block text-sm font-medium mb-2">分类</label>
        <div className="grid grid-cols-3 gap-2">
          {categories.map((c) => (
            <button
              key={c.name}
              type="button"
              onClick={() => setCategory(c.name)}
              className={`h-12 rounded-md text-sm transition ${
                category === c.name
                  ? "bg-primary text-white"
                  : "bg-page text-text-primary hover:bg-primary-faint"
              }`}
            >
              <div className="text-lg">{c.icon}</div>
              <div className="text-xs mt-0.5">{c.name}</div>
            </button>
          ))}
        </div>
      </div>

      {/* 日期 */}
      <div>
        <label className="block text-sm font-medium mb-2">日期</label>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="w-full h-11 px-3 border border-divider rounded-md focus:outline-none focus:border-primary-light"
        />
      </div>

      {/* 备注 */}
      <div>
        <label className="block text-sm font-medium mb-2">备注（可选）</label>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="添加备注"
          className="w-full h-11 px-3 border border-divider rounded-md focus:outline-none focus:border-primary-light"
        />
      </div>

      {error && <div className="text-rise text-sm">{error}</div>}

      <div className="flex gap-3 pt-2">
        <button
          type="button"
          onClick={() => router.back()}
          className="flex-1 h-11 border border-primary text-primary rounded-md font-medium hover:bg-primary-faint transition"
        >
          取消
        </button>
        <button
          type="submit"
          disabled={loading}
          className="flex-1 h-11 bg-primary text-white rounded-md font-medium hover:bg-primary-light transition disabled:opacity-50"
        >
          {loading ? "保存中..." : "保存"}
        </button>
      </div>
    </form>
  );
}
