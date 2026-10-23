import { redirect, notFound } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getAccountBalance } from "@/lib/balance";
import { prisma } from "@/lib/db";
import { formatCurrency, formatDate } from "@/lib/utils";
import PageHeader from "@/components/PageHeader";
import { BottomNav } from "@/components/BottomNav";
import AccountActions from "./AccountActions";

export default async function AccountDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const id = parseInt(params.id);
  const account = await prisma.cashAccount.findUnique({ where: { id } });
  if (!account || account.deletedAt) notFound();

  const balance = await getAccountBalance(id);
  const transactions = await prisma.cashTransaction.findMany({
    where: { accountId: id, deletedAt: null },
    orderBy: { transactionDate: "desc" },
    take: 30,
  });

  return (
    <div className="min-h-screen pb-20 md:pb-0">
      <PageHeader title={account.name} backHref="/accounts" />

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-4">
        <div className="bg-card rounded-lg p-6 shadow-sm">
          <div className="text-text-secondary text-sm">当前余额</div>
          <div
            className={`text-3xl font-bold mt-2 ${
              balance >= 0 ? "text-rise" : "text-fall"
            }`}
          >
            {formatCurrency(balance)}
          </div>
          <div className="text-xs text-text-tertiary mt-2">
            期初 ¥{Number(account.initialBalance).toFixed(2)} + 流水累计
          </div>
        </div>

        <AccountActions
          accountId={id}
          currentBalance={balance}
        />

        <section>
          <h2 className="text-lg font-bold mb-3">流水记录（最近30条）</h2>
          {transactions.length === 0 ? (
            <div className="bg-card rounded-lg p-6 text-center text-text-secondary text-sm">
              该账户还没有流水
            </div>
          ) : (
            <div className="bg-card rounded-lg shadow-sm divide-y divide-divider">
              {transactions.map((t) => {
                const amount = Number(t.amount);
                return (
                  <div key={t.id} className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-medium">{t.category}</div>
                        <div className="text-xs text-text-secondary mt-0.5">
                          {formatDate(t.transactionDate)}
                          {t.description && ` · ${t.description}`}
                        </div>
                      </div>
                      <div
                        className={`text-base font-bold ${
                          amount >= 0 ? "text-rise" : "text-fall"
                        }`}
                      >
                        {amount >= 0 ? "+" : ""}
                        {formatCurrency(Math.abs(amount))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <BottomNav />
    </div>
  );
}
