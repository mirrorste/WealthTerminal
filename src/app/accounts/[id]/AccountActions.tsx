"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatCurrency } from "@/lib/utils";

export default function AccountActions({
  accountId,
  currentBalance,
}: {
  accountId: number;
  currentBalance: number;
}) {
  const router = useRouter();
  const [calibrateOpen, setCalibrateOpen] = useState(false);
  const [calibrateAmount, setCalibrateAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  // P2-3 修复：前端区分「归档」与「删除」两个入口
  // 归档：强制归档（mode=archive），数据保留可查，永不物理删除
  // 删除：交由后端按引用关系自动判定（有引用→归档，无引用→物理删除）
  const handleArchive = async () => {
    if (
      !confirm(
        "确定归档该账户？\n归档后账户不再出现在列表中，历史流水与报表数据全部保留。"
      )
    )
      return;
    await runDelete("?mode=archive");
  };

  const handleDelete = async () => {
    if (
      !confirm(
        "确定删除该账户？\n若该账户存在流水，系统会自动改为归档（数据保留）；无流水才会真正删除。"
      )
    )
      return;
    await runDelete("");
  };

  const runDelete = async (query: string) => {
    setLoading(true);
    setError("");
    setInfo("");
    try {
      const res = await fetch(`/api/accounts/${accountId}${query}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error);
        return;
      }
      setInfo(data.message || (data.archived ? "已归档" : "已删除"));
      router.push("/accounts");
      router.refresh();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCalibrate = async () => {
    setError("");
    setInfo("");
    setLoading(true);
    try {
      const res = await fetch(`/api/accounts/${accountId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ calibrateAmount: calibrateAmount }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error);
        return;
      }
      setInfo("校准完成");
      setCalibrateOpen(false);
      setCalibrateAmount("");
      router.refresh();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-card rounded-lg p-4 shadow-sm space-y-2">
      <div className="flex gap-2">
        <button
          onClick={() => setCalibrateOpen(!calibrateOpen)}
          className="flex-1 h-10 border border-primary text-primary rounded-md text-sm hover:bg-primary-faint"
        >
          校准余额
        </button>
        <button
          onClick={handleArchive}
          disabled={loading}
          className="flex-1 h-10 border border-primary text-primary rounded-md text-sm hover:bg-primary-faint disabled:opacity-50"
        >
          归档（保留数据）
        </button>
        <button
          onClick={handleDelete}
          disabled={loading}
          className="flex-1 h-10 border border-semantic-danger text-semantic-danger rounded-md text-sm hover:bg-red-50 disabled:opacity-50"
        >
          删除
        </button>
      </div>

      {calibrateOpen && (
        <div className="border-t border-divider pt-3 space-y-2">
          <div className="text-sm text-text-secondary">
            当前余额：{formatCurrency(currentBalance)}
          </div>
          <div className="text-sm">录入实际余额：</div>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary">¥</span>
            <input
              type="number"
              step="0.01"
              value={calibrateAmount}
              onChange={(e) => setCalibrateAmount(e.target.value)}
              className="w-full h-10 pl-8 pr-3 border border-divider rounded-md text-right"
              placeholder="实际余额"
            />
          </div>
          <button
            onClick={handleCalibrate}
            disabled={loading || !calibrateAmount}
            className="w-full h-10 bg-primary text-white rounded-md text-sm disabled:opacity-50"
          >
            确认校准
          </button>
        </div>
      )}

      {error && <div className="text-rise text-sm">{error}</div>}
      {info && <div className="text-semantic-success text-sm">{info}</div>}
    </div>
  );
}
