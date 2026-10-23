import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import PageHeader from "@/components/PageHeader";
import { BottomNav } from "@/components/BottomNav";
import TransferForm from "./TransferForm";

export default async function TransferPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const accounts = await prisma.cashAccount.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, accountType: true },
  });

  if (accounts.length < 2) {
    return (
      <div className="min-h-screen pb-20">
        <PageHeader title="账户转账" backHref="/dashboard" />
        <main className="max-w-2xl mx-auto px-4 py-6">
          <div className="bg-card rounded-lg p-8 text-center text-text-secondary">
            <div className="text-4xl mb-2">🔄</div>
            <div className="mb-4">转账需要至少 2 个账户</div>
            <a
              href="/accounts/new"
              className="inline-block px-4 py-2 bg-primary text-white rounded-md text-sm"
            >
              新建账户
            </a>
          </div>
        </main>
        <BottomNav />
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-20">
      <PageHeader title="账户转账" backHref="/dashboard" />
      <main className="max-w-2xl mx-auto px-4 py-6">
        <TransferForm accounts={accounts} />
      </main>
      <BottomNav />
    </div>
  );
}
