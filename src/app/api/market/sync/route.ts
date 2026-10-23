import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { syncMarketPrices } from "@/lib/market-sync";

async function checkAuth() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  return null;
}

export async function POST(req: NextRequest) {
  const authError = await checkAuth();
  if (authError) return authError;

  try {
    const result = await syncMarketPrices();
    return NextResponse.json({
      success: true,
      updated: result.updated,
      total: result.total,
      errors: result.errors,
      alerts: result.alerts,
    });
  } catch (e: any) {
    return NextResponse.json({ error: "服务器内部错误，请稍后重试" }, { status: 500 });
  }
}
