import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";

async function checkAuth() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  return null;
}

export async function GET(req: NextRequest) {
  const authError = await checkAuth();
  if (authError) return authError;

  const url = new URL(req.url);
  const code = url.searchParams.get("code");

  if (code) {
    const prices = await prisma.investmentMarketPrice.findMany({
      where: { code },
      orderBy: { priceDate: "desc" },
      take: 30,
    });
    return NextResponse.json({ prices });
  }

  // 返回所有最新行情
  const latestPrices = await prisma.$queryRaw`
    SELECT code, name, price, price_date as priceDate, source, provider_name as providerName, updated_at as updatedAt
    FROM investment_market_price
    WHERE (code, price_date) IN (
      SELECT code, MAX(price_date) FROM investment_market_price GROUP BY code
    )
    ORDER BY code
  `;

  return NextResponse.json({ prices: latestPrices });
}
