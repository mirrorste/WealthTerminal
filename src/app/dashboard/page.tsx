import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import DashboardClient from "./DashboardClient";

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  // 客户端通过 useEffect 调用 /api/dashboard 获取聚合数据
  return <DashboardClient />;
}
