"use client";

import { useState, useEffect } from "react";
import PageHeader from "@/components/PageHeader";
import { BottomNav } from "@/components/BottomNav";
import { Database, Download, Clock, Trash2, Shield, FileDown } from "lucide-react";

interface BackupInfo {
  name: string;
  size: number;
  createdAt: string;
}

export default function BackupPage() {
  const [info, setInfo] = useState<{ dbSize: number; backups: BackupInfo[]; keepDays: number } | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchInfo = async () => {
    const res = await fetch("/api/backup");
    if (res.ok) {
      const data = await res.json();
      setInfo(data);
    }
  };

  useEffect(() => {
    fetchInfo();
  }, []);

  const handleBackup = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/backup", { method: "POST" });
      if (!res.ok) throw new Error("备份失败");
      await fetchInfo();
    } catch (e: any) {
      alert(e.message || "备份失败");
    } finally {
      setLoading(false);
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  };

  return (
    <div className="min-h-screen pb-20 md:pb-0 bg-page">
      <PageHeader title="数据备份" backHref="/more" />
      <main className="max-w-lg mx-auto px-4 py-6 space-y-4">
        <div className="bg-card rounded-lg p-6 shadow-sm text-center">
          <Database className="w-12 h-12 text-primary mx-auto mb-3" />
          <h2 className="text-lg font-bold mb-1">手动备份数据库</h2>
          <p className="text-sm text-text-secondary mb-4">
            立即复制 SQLite 数据库文件到备份目录
          </p>
          <button
            onClick={handleBackup}
            disabled={loading}
            className="inline-flex items-center gap-2 h-11 px-6 bg-primary text-white rounded-md font-medium hover:bg-primary-light disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {loading ? "备份中..." : "立即备份"}
          </button>
        </div>

        <div className="bg-card rounded-lg p-4 shadow-sm">
          <h3 className="font-bold text-sm mb-3 flex items-center gap-2">
            <Clock className="w-4 h-4 text-text-secondary" />
            自动备份策略
          </h3>
          <div className="text-sm text-text-secondary space-y-1">
            <p>• 每日 02:00 自动复制数据库文件到备份目录</p>
            <p>• 保留最近 {info?.keepDays || 30} 天备份，超期自动清理</p>
            <p>• 当前数据库大小：{info ? formatSize(info.dbSize) : "—"}</p>
          </div>
        </div>

        <div className="bg-card rounded-lg p-4 shadow-sm">
          <h3 className="font-bold text-sm mb-3">备份记录</h3>
          {info && info.backups.length > 0 ? (
            <div className="space-y-2">
              {info.backups.map((b) => (
                <div key={b.name} className="flex items-center justify-between p-2 bg-page rounded">
                  <div className="text-sm">{b.name}</div>
                  <div className="flex items-center gap-2">
                    <div className="text-xs text-text-secondary">{formatSize(b.size)}</div>
                    <a
                      href={`/api/backup?name=${encodeURIComponent(b.name)}`}
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                      title="下载备份文件"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      下载
                    </a>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-sm text-text-secondary text-center py-4">暂无备份记录</div>
          )}
        </div>

        <div className="bg-card rounded-lg p-4 shadow-sm">
          <h3 className="font-bold text-sm mb-3 flex items-center gap-2">
            <Shield className="w-4 h-4 text-text-secondary" />
            数据恢复说明
          </h3>
          <ol className="text-sm text-text-secondary space-y-1 list-decimal list-inside">
            <li>停止应用服务（<code className="bg-page px-1 rounded text-xs">npm stop</code> 或终止容器）</li>
            <li>下载目标备份文件到服务器</li>
            <li>用备份文件替换当前数据库文件（本地部署：<code className="bg-page px-1 rounded text-xs">prisma/prisma/dev.db</code>；Docker 部署：<code className="bg-page px-1 rounded text-xs">/app/prisma/dev.db</code>；以「当前数据库」显示的实际文件为准，替换前建议同时删除同目录下的 -wal / -shm 文件）</li>
            <li>重新启动应用服务（<code className="bg-page px-1 rounded text-xs">npm start</code> 或重启容器）</li>
          </ol>
          <p className="text-xs text-text-tertiary mt-2">
            注意：恢复会覆盖当前所有数据，建议在恢复前再执行一次手动备份作为二次保险。
          </p>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
          <div className="flex items-start gap-2">
            <Shield className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-800 leading-relaxed">
              本工具仅为资产台账记录，不构成投资建议，市场有风险，投资需谨慎。
            </p>
          </div>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
