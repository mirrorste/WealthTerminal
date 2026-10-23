import { redirect } from "next/navigation";
import { getSession, isUserSetup } from "@/lib/auth";

export default async function Home() {
  const setup = await isUserSetup();
  if (!setup) {
    redirect("/setup");
  }
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  redirect("/dashboard");
}
