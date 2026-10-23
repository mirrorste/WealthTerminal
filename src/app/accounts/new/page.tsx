import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import PageHeader from "@/components/PageHeader";
import NewAccountForm from "./NewAccountForm";

export default async function NewAccountPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <div className="min-h-screen pb-20">
      <PageHeader title="新建账户" backHref="/accounts" />
      <main className="max-w-2xl mx-auto px-4 py-6">
        <NewAccountForm />
      </main>
    </div>
  );
}
