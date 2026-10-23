"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Account {
  id: number;
  name: string;
  accountType: string;
}

export default function TransferForm({ accounts }: { accounts: Account[] }) {
  const router = useRouter();
  const [fromId, setFromId] = useState(accounts[0].id.toString());
  const [toId, setToId] = useState(accounts[1].id.toString());
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (fromId === toId) {
      setError("转入转出账户不能相同");
      return;
    }
    if (!amount || parseFloat(amount) <= 0) {
      setError("请输入有效金额");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromAccountId: parseInt(fromId),
          toAccountId: parseInt(toId),
          amount: parseFloat(amount),
          transactionDate: date,
          description: description || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error);
        return;
      }
      setSuccess(`转账成功！双方账户已同步更新`);
      setTimeout(() => {
        router.push("/dashboard");
        router.refresh();
      }, 1500);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="bg-card rounded-lg p-6 shadow-sm space-y-4">
      <div className="text-center text-text-secondary text-sm pb-2 border-b border-divider">
        转账将生成两条共享 transfer_id 的联动流水
      </div>

      <div>
        <label className="block text-sm font-medium mb-2">从（转出）</label>
        <select
          value={fromId}
          onChange={(e) => setFromId(e.target.value)}
          className="w-full h-11 px-3 border border-divider rounded-md focus:outline-none focus:border-primary-light"
        >
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex justify-center text-2xl text-text-tertiary">↓</div>

      <div>
        <label className="block text-sm font-medium mb-2">到（转入）</label>
        <select
          value={toId}
          onChange={(e) => setToId(e.target.value)}
          className="w-full h-11 px-3 border border-divider rounded-md focus:outline-none focus:border-primary-light"
        >
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>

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
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium mb-2">日期</label>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="w-full h-11 px-3 border border-divider rounded-md focus:outline-none focus:border-primary-light"
        />
      </div>

      <div>
        <label className="block text-sm font-medium mb-2">备注（可选）</label>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="如：生活费、还信用卡"
          className="w-full h-11 px-3 border border-divider rounded-md focus:outline-none focus:border-primary-light"
        />
      </div>

      {error && <div className="text-rise text-sm bg-red-50 p-3 rounded-md">{error}</div>}
      {success && <div className="text-semantic-success text-sm bg-teal-50 p-3 rounded-md">{success}</div>}

      <button
        type="submit"
        disabled={loading}
        className="w-full h-12 bg-primary text-white rounded-md font-medium hover:bg-primary-light transition disabled:opacity-50"
      >
        {loading ? "转账中..." : "确认转账"}
      </button>
    </form>
  );
}
