import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import PageHeader from "@/components/PageHeader";
import { BottomNav } from "@/components/BottomNav";
import SettingsClient from "./SettingsClient";

export default async function SettingsPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <div className="min-h-screen pb-20">
      <PageHeader title="设置" backHref="/dashboard" />
      <main className="max-w-2xl mx-auto px-4 py-6">
        <SettingsClient />
      </main>
      <BottomNav />
    </div>
  );
}
