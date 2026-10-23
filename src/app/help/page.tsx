import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import PageHeader from "@/components/PageHeader";
import { BottomNav } from "@/components/BottomNav";

export default async function HelpPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <div className="min-h-screen pb-20 md:pb-0 bg-page">
      <PageHeader title="使用说明" backHref="/more" />
      <main className="max-w-lg mx-auto px-4 py-6 space-y-4">
        <section className="bg-card rounded-lg p-4 shadow-sm">
          <h2 className="font-bold text-sm mb-2">快速记账（手机 4 步）</h2>
          <ol className="text-sm text-text-secondary space-y-1 list-decimal list-inside">
            <li>打开应用，进入首页</li>
            <li>点击「记一笔」快捷入口</li>
            <li>选择账户 → 录入金额 → 选择收支类型与分类</li>
            <li>点击保存，余额实时更新</li>
          </ol>
        </section>

        <section className="bg-card rounded-lg p-4 shadow-sm">
          <h2 className="font-bold text-sm mb-2">核心功能</h2>
          <ul className="text-sm text-text-secondary space-y-1">
            <li>• <strong>现金账户</strong>：管理银行账户，余额由流水自动累计</li>
            <li>• <strong>收支流水</strong>：记录每笔收入与支出，支持分类与标签</li>
            <li>• <strong>账户转账</strong>：A 账户向 B 账户转账，自动生成双流水</li>
            <li>• <strong>投资标的</strong>：录入基金、黄金、债券等持仓，自动计算市值与盈亏</li>
            <li>• <strong>自动行情</strong>：交易日收盘后自动更新基金净值（手动估值优先）</li>
            <li>• <strong>实物资产</strong>：房产、车辆、贵重物品的购买成本与当前估值</li>
            <li>• <strong>保险</strong>：保障型/储蓄型保单，保额仅展示不计入总资产</li>
            <li>• <strong>负债</strong>：房贷、车贷、消费贷，自动计算负债净资产比率</li>
            <li>• <strong>目标配置</strong>：按资产配置大类设置目标占比，偏离超 ±5% 自动提醒</li>
            <li>• <strong>Excel 导出</strong>：一键导出全部台账数据</li>
            <li>• <strong>数据备份</strong>：每日自动备份数据库，支持手动即时备份</li>
          </ul>
        </section>

        <section className="bg-card rounded-lg p-4 shadow-sm">
          <h2 className="font-bold text-sm mb-2">数据恢复</h2>
          <ol className="text-sm text-text-secondary space-y-1 list-decimal list-inside">
            <li>停止应用服务（终止运行中的进程或容器）</li>
            <li>在「数据备份」页下载目标备份文件到服务器</li>
            <li>用备份文件替换当前数据库文件（默认 ./prisma/dev.db）</li>
            <li>重新启动应用服务</li>
          </ol>
          <p className="text-xs text-text-tertiary mt-1">
            恢复会覆盖当前数据，恢复前建议先手动备份一次作为二次保险。
          </p>
        </section>

        <section className="bg-card rounded-lg p-4 shadow-sm">
          <h2 className="font-bold text-sm mb-2">注意事项</h2>
          <ul className="text-sm text-text-secondary space-y-1">
            <li>• 删除存在关联记录的账户/标的将执行归档（软删除），数据保留可查</li>
            <li>• 密码仅本地存储，无找回功能，请妥善保管</li>
            <li>• 行情数据来自公开接口，可能存在延迟或失败，以实际为准</li>
          </ul>
        </section>

        <div className="text-center text-xs text-text-tertiary py-4">
          本工具仅为资产台账记录，不构成投资建议，市场有风险，投资需谨慎。
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
