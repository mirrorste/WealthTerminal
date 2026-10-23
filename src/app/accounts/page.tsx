import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getAccountsWithBalances } from "@/lib/balance";
import { formatCurrency } from "@/lib/utils";
import PageHeader from "@/components/PageHeader";
import { BottomNav } from "@/components/BottomNav";

export default async function AccountsPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const accounts = await getAccountsWithBalances();

  return (
    <div className="min-h-screen pb-20 md:pb-0">
      <PageHeader title="现金账户" backHref="/dashboard" />

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="text-text-secondary text-sm">共 {accounts.length} 个账户</div>
          <div className="flex items-center gap-2">
            <Link
              href="/transactions"
              className="px-4 py-2 border border-divider text-text-secondary rounded-md text-sm hover:bg-page transition"
            >
              查看全部流水
            </Link>
            <Link
              href="/accounts/new"
              className="px-4 py-2 bg-primary text-white rounded-md text-sm"
            >
              + 新建账户
            </Link>
          </div>
        </div>

        {accounts.length === 0 ? (
          <div className="bg-card rounded-lg p-8 text-center text-text-secondary">
            <div className="text-4xl mb-2">🏦</div>
            <div className="mb-4">还没有账户</div>
            <Link
              href="/accounts/new"
              className="inline-block px-4 py-2 bg-primary text-white rounded-md text-sm"
            >
              新建第一个账户
            </Link>
          </div>
        ) : (
          <div className="bg-card rounded-lg shadow-sm divide-y divide-divider">
            {accounts.map((a) => (
              <Link
                key={a.id}
                href={`/accounts/${a.id}`}
                className="p-4 flex items-center justify-between hover:bg-page transition"
              >
                <div>
                  <div className="font-medium">{a.name}</div>
                  <div className="text-xs text-text-secondary mt-0.5">
                    {getAccountTypeLabel(a.accountType)}
                  </div>
                </div>
                <div className="text-right">
                  <div
                    className={`text-lg font-bold ${
                      a.balance >= 0 ? "text-rise" : "text-fall"
                    }`}
                  >
                    {formatCurrency(a.balance)}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>

      <BottomNav />
    </div>
  );
}

function getAccountTypeLabel(type: string) {
  const map: Record<string, string> = {
    savings: "储蓄账户",
    credit: "信用卡",
    cash: "现金",
    alipay: "支付宝",
    wechat: "微信钱包",
    other: "其他",
  };
  return map[type] || type;
}
