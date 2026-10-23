import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import PageHeader from "@/components/PageHeader";
import NewTransactionForm from "./NewTransactionForm";

export default async function NewTransactionPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const accounts = await prisma.cashAccount.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true },
  });

  return (
    <div className="min-h-screen pb-20">
      <PageHeader title="记一笔" backHref="/dashboard" />
      <main className="max-w-2xl mx-auto px-4 py-6">
        <NewTransactionForm accounts={accounts} />
      </main>
    </div>
  );
}
