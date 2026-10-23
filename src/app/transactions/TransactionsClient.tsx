"use client";

import { useEffect, useState } from "react";
import PageHeader from "@/components/PageHeader";
import { BottomNav } from "@/components/BottomNav";
import { formatCurrency, formatDate } from "@/lib/utils";

interface Tx {
  id: number;
  accountId: number;
  amount: string;
  type: string;
  category: string;
  subCategory?: string | null;
  description?: string | null;
  transactionDate: string;
  transferRelatedId?: number | null;
  account: { name: string };
}

// 转账流水须走转账页撤销，不允许直接编辑/删除
function isTransfer(t: Tx) {
  return t.type === "transfer_in" || t.type === "transfer_out";
}

export default function TransactionsClient() {
  const [transactions, setTransactions] = useState<Tx[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Tx | null>(null);
  const [editForm, setEditForm] = useState({
    amount: "",
    category: "",
    description: "",
    transactionDate: "",
  });
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [saving, setSaving] = useState(false);

  async function fetchList() {
    const res = await fetch("/api/transactions");
    if (res.ok) {
      const data = await res.json();
      setTransactions(data.transactions || []);
    }
    setLoading(false);
  }

  useEffect(() => {
    fetchList();
  }, []);

  function flash(text: string, ok = true) {
    setMsg({ text, ok });
    setTimeout(() => setMsg(null), 2500);
  }

  function openEdit(t: Tx) {
    setEditing(t);
    setEditForm({
      amount: String(Math.abs(Number(t.amount))),
      category: t.category,
      description: t.description || "",
      transactionDate: new Date(t.transactionDate).toISOString().slice(0, 10),
    });
  }

  async function handleSave() {
    if (!editing) return;
    const amount = parseFloat(editForm.amount);
    if (!editForm.category || isNaN(amount) || amount <= 0) {
      flash("金额和分类必填，金额需大于 0", false);
      return;
    }
    setSaving(true);
    const res = await fetch(`/api/transactions/${editing.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amount,
        category: editForm.category,
        description: editForm.description,
        transactionDate: editForm.transactionDate,
      }),
    });
    const data = await res.json();
    setSaving(false);
    if (res.ok) {
      flash("已保存");
      setEditing(null);
      fetchList();
    } else {
      flash(data.error || "保存失败", false);
    }
  }

  async function handleDelete(t: Tx) {
    if (!confirm(`确定删除该「${t.category}」流水？删除后账户余额将自动回滚。`)) return;
    const res = await fetch(`/api/transactions/${t.id}`, { method: "DELETE" });
    const data = await res.json();
    if (res.ok) {
      flash("已删除");
      fetchList();
    } else {
      flash(data.error || "删除失败", false);
    }
  }

  return (
    <div className="min-h-screen pb-20 md:pb-0">
      <PageHeader title="全部流水" backHref="/dashboard" />
      <main className="max-w-4xl mx-auto px-4 py-6 space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-text-secondary text-sm">最近 100 条</div>
          <a
            href="/transactions/new"
            className="px-4 py-2 bg-primary text-white rounded-md text-sm"
          >
            + 新增
          </a>
        </div>

        {msg && (
          <div
            className={`text-sm rounded-lg p-3 ${
              msg.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
            }`}
          >
            {msg.text}
          </div>
        )}

        {loading ? (
          <div className="text-center text-text-secondary py-12">加载中...</div>
        ) : transactions.length === 0 ? (
          <div className="bg-card rounded-lg p-8 text-center text-text-secondary">
            <div className="text-4xl mb-2">📝</div>
            <div>还没有流水</div>
          </div>
        ) : (
          <div className="bg-card rounded-lg shadow-sm divide-y divide-divider">
            {transactions.map((t) => {
              const amount = Number(t.amount);
              return (
                <div key={t.id} className="p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="font-medium">{t.category}</div>
                      <div className="text-xs text-text-secondary mt-0.5">
                        {t.account.name} · {formatDate(t.transactionDate)}
                        {isTransfer(t) && ` · ${t.type === "transfer_in" ? "转入" : "转出"}`}
                        {t.description && ` · ${t.description}`}
                      </div>
                    </div>
                    <div
                      className={`text-base font-bold mr-2 ${
                        amount >= 0 ? "text-rise" : "text-fall"
                      }`}
                    >
                      {amount >= 0 ? "+" : ""}
                      {formatCurrency(Math.abs(amount))}
                    </div>
                    {isTransfer(t) ? (
                      <span className="text-xs text-text-tertiary shrink-0">
                        请到转账页撤销
                      </span>
                    ) : (
                      <div className="flex gap-1 shrink-0">
                        <button
                          onClick={() => openEdit(t)}
                          className="px-2 py-1 text-xs bg-blue-50 text-blue-600 rounded"
                          title="编辑"
                        >
                          编辑
                        </button>
                        <button
                          onClick={() => handleDelete(t)}
                          className="px-2 py-1 text-xs bg-red-50 text-red-600 rounded"
                          title="删除"
                        >
                          删除
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* 编辑弹窗 */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end md:items-center justify-center">
          <div className="bg-white w-full md:w-96 rounded-t-2xl md:rounded-2xl p-5 space-y-4">
            <div className="font-bold">编辑流水</div>
            <div className="text-xs text-text-secondary">
              {editing.account.name} · 类型：{editing.type === "income" ? "收入" : "支出"}（不可改）
            </div>
            <div>
              <label className="text-sm text-text-secondary">金额</label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={editForm.amount}
                onChange={(e) => setEditForm({ ...editForm, amount: e.target.value })}
                className="w-full mt-1 border border-gray-300 rounded-lg px-3 py-2 text-base"
              />
            </div>
            <div>
              <label className="text-sm text-text-secondary">分类</label>
              <input
                type="text"
                value={editForm.category}
                onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                className="w-full mt-1 border border-gray-300 rounded-lg px-3 py-2"
              />
            </div>
            <div>
              <label className="text-sm text-text-secondary">日期</label>
              <input
                type="date"
                value={editForm.transactionDate}
                onChange={(e) => setEditForm({ ...editForm, transactionDate: e.target.value })}
                className="w-full mt-1 border border-gray-300 rounded-lg px-3 py-2"
              />
            </div>
            <div>
              <label className="text-sm text-text-secondary">备注（可选）</label>
              <input
                type="text"
                value={editForm.description}
                onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                className="w-full mt-1 border border-gray-300 rounded-lg px-3 py-2"
              />
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setEditing(null)}
                className="flex-1 py-2.5 border border-gray-300 rounded-lg text-gray-600"
              >
                取消
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex-1 py-2.5 bg-primary text-white rounded-lg disabled:opacity-50"
              >
                {saving ? "保存中..." : "保存"}
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
