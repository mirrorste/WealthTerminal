"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Shield, Info } from "lucide-react";

export default function SettingsClient() {
  const router = useRouter();
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (newPassword !== confirmPassword) {
      setError("两次输入的新密码不一致");
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 20) {
      setError("新密码长度需为 6-20 位");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "change_password",
          password: oldPassword,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error);
        return;
      }
      setSuccess("密码修改成功");
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="space-y-4">
      {/* 密码修改 */}
      <div className="bg-card rounded-lg p-6 shadow-sm">
        <h2 className="text-lg font-bold mb-4">修改密码</h2>
        <form onSubmit={handleChangePassword} className="space-y-3">
          <div>
            <label className="block text-sm font-medium mb-1">原密码</label>
            <input
              type="password"
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              className="w-full h-11 px-3 border border-divider rounded-md focus:outline-none focus:border-primary-light"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">新密码（6-20位）</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full h-11 px-3 border border-divider rounded-md focus:outline-none focus:border-primary-light"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">确认新密码</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full h-11 px-3 border border-divider rounded-md focus:outline-none focus:border-primary-light"
              required
            />
          </div>
          {error && <div className="text-rise text-sm">{error}</div>}
          {success && <div className="text-semantic-success text-sm">{success}</div>}
          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 bg-primary text-white rounded-md font-medium hover:bg-primary-light disabled:opacity-50"
          >
            {loading ? "修改中..." : "修改密码"}
          </button>
        </form>
      </div>

      {/* 系统信息 */}
      <div className="bg-card rounded-lg p-6 shadow-sm">
        <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
          <Info className="w-5 h-5 text-primary" />
          系统信息
        </h2>
        <div className="text-sm text-text-secondary space-y-2">
          <div className="flex justify-between">
            <span>应用名称</span>
            <span className="text-text-primary">个人财富管理终端</span>
          </div>
          <div className="flex justify-between">
            <span>版本</span>
            <span className="text-text-primary">M4（个人自用版）</span>
          </div>
          <div className="flex justify-between">
            <span>技术栈</span>
            <span className="text-text-primary">Next.js 14 + SQLite</span>
          </div>
          <div className="flex justify-between">
            <span>数据库</span>
            <span className="text-text-primary">SQLite（WAL 模式）</span>
          </div>
          <div className="flex justify-between">
            <span>行情源</span>
            <span className="text-text-primary">AKShare + HTTP 兜底</span>
          </div>
        </div>
      </div>

      {/* 免责声明常驻 */}
      <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
        <div className="flex items-start gap-2">
          <Shield className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-medium text-amber-800 mb-1">免责声明</div>
            <p className="text-xs text-amber-800 leading-relaxed">
              本工具仅为资产台账记录，不构成投资建议，市场有风险，投资需谨慎。
            </p>
          </div>
        </div>
      </div>

      <button
        onClick={handleLogout}
        className="w-full h-11 border border-semantic-danger text-semantic-danger rounded-md font-medium hover:bg-red-50"
      >
        退出登录
      </button>
    </div>
  );
}
