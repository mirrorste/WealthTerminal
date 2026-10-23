import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { fetchFundNavHistory } from "@/lib/market-sync";

// 拉取 AKShare 历史净值（成立来全量）并回填净值历史表
// - 已存在的日期不覆盖（保留手动录入）
// - 回填后同步更新行情表最新值，使列表/看板取价立即刷新
export async function POST(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const id = parseInt(params.id);
  const item = await prisma.investmentItem.findUnique({ where: { id } });
  if (!item || item.deletedAt) {
    return NextResponse.json({ error: "标的不存在" }, { status: 404 });
  }
  // 基金 / 黄金 ETF / 债券基金均可从 AKShare 拉到成立来历史净值
  if (!["fund", "gold", "bond"].includes(item.type)) {
    return NextResponse.json(
      { error: "该类型标的暂不支持历史净值同步" },
      { status: 400 }
    );
  }

  const { points, error } = await fetchFundNavHistory(item.code);
  if (error || points.length === 0) {
    return NextResponse.json(
      { error: error || `未查询到 ${item.code} 的历史净值（代码可能不存在）` },
      { status: 502 }
    );
  }

  // 已有日期集合（避免重复；手动录入不被覆盖）
  const existing = await prisma.investmentNetValueHistory.findMany({
    where: { itemId: id },
    select: { valueDate: true },
  });
  const existingTimes = new Set(existing.map((e) => e.valueDate.getTime()));
  const newRows = points
    .filter((p) => !existingTimes.has(new Date(`${p.date}T00:00:00`).getTime()))
    .map((p) => ({
      itemId: id,
      netValue: p.nav,
      valueDate: new Date(`${p.date}T00:00:00`),
      source: "api",
    }));

  if (newRows.length > 0) {
    await prisma.investmentNetValueHistory.createMany({ data: newRows });
  }

  // 用最新一条历史净值刷新行情表（source=api 使 stale=fresh）
  const latest = points[points.length - 1];
  const latestDate = new Date(`${latest.date}T00:00:00`);
  await prisma.investmentMarketPrice.upsert({
    where: { code_priceDate: { code: item.code, priceDate: latestDate } },
    update: {
      price: latest.nav,
      name: item.name,
      source: "api",
      providerName: "akshare",
      updatedAt: new Date(),
    },
    create: {
      code: item.code,
      name: item.name,
      price: latest.nav,
      priceDate: latestDate,
      source: "api",
      providerName: "akshare",
    },
  });

  return NextResponse.json({
    success: true,
    total: points.length,
    added: newRows.length,
    latest: { date: latest.date, nav: latest.nav },
  });
}
