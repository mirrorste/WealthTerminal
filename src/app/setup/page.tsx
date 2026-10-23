import { redirect } from "next/navigation";
import { isUserSetup } from "@/lib/auth";
import SetupForm from "./SetupForm";

// 强制每次请求动态渲染，避免构建期把 isUserSetup() 结果预渲染为静态缓存
export const dynamic = "force-dynamic";

// 已初始化用户访问 /setup 时直接跳登录页，避免误显示设置密码表单
export default async function SetupPage() {
  if (await isUserSetup()) {
    redirect("/login");
  }
  return <SetupForm />;
}
