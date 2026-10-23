"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function SetupForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("两次输入的密码不一致");
      return;
    }
    if (password.length < 6 || password.length > 20) {
      setError("密码长度需为 6-20 位");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "setup", password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "设置失败");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-card rounded-lg shadow-sm p-8">
        <div className="text-center mb-8">
          <div className="text-3xl font-bold text-primary mb-2">💼 财富终端</div>
          <p className="text-text-secondary text-sm">个人自用版 · 首次使用请设置访问密码</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-2">设置密码（6-20位）</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-10 px-3 border border-divider rounded-md focus:outline-none focus:border-primary-light"
              placeholder="请输入密码"
              autoFocus
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-2">确认密码</label>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="w-full h-10 px-3 border border-divider rounded-md focus:outline-none focus:border-primary-light"
              placeholder="再次输入密码"
              required
            />
          </div>

          {error && <div className="text-rise text-sm">{error}</div>}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-10 bg-primary text-white rounded-md font-medium hover:bg-primary-light transition disabled:opacity-50"
          >
            {loading ? "设置中..." : "完成设置"}
          </button>

          <div className="text-xs text-text-tertiary text-center pt-4">
            本工具仅为资产台账记录，不构成投资建议，市场有风险，投资需谨慎。
          </div>
        </form>
      </div>
    </div>
  );
}
