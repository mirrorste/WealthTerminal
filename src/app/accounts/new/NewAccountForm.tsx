"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const ACCOUNT_TYPES = [
  { value: "savings", label: "储蓄账户" },
  { value: "credit", label: "信用卡" },
  { value: "cash", label: "现金" },
  { value: "alipay", label: "支付宝" },
  { value: "wechat", label: "微信钱包" },
  { value: "other", label: "其他" },
];

export default function NewAccountForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [accountType, setAccountType] = useState("savings");
  const [initialBalance, setInitialBalance] = useState("0");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!name.trim()) {
      setError("请输入账户名称");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          accountType,
          initialBalance: parseFloat(initialBalance) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "创建失败");
        return;
      }
      router.push("/accounts");
      router.refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="bg-card rounded-lg p-6 shadow-sm space-y-4">
      <div>
        <label className="block text-sm font-medium mb-2">
          账户名称 <span className="text-rise">*</span>
        </label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="如：招行活期"
          className="w-full h-11 px-3 border border-divider rounded-md focus:outline-none focus:border-primary-light"
          required
        />
      </div>

      <div>
        <label className="block text-sm font-medium mb-2">账户类型</label>
        <select
          value={accountType}
          onChange={(e) => setAccountType(e.target.value)}
          className="w-full h-11 px-3 border border-divider rounded-md focus:outline-none focus:border-primary-light"
        >
          {ACCOUNT_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium mb-2">初始余额</label>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary">¥</span>
          <input
            type="number"
            step="0.01"
            value={initialBalance}
            onChange={(e) => setInitialBalance(e.target.value)}
            className="w-full h-11 pl-8 pr-3 border border-divider rounded-md focus:outline-none focus:border-primary-light text-right"
            inputMode="decimal"
          />
        </div>
        <div className="text-xs text-text-tertiary mt-1">
          直接作为期初余额计入，不会生成流水记录
        </div>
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
