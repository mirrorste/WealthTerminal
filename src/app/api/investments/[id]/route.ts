import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { recordChange } from "@/lib/balance";
import { decideReferenceAction, guardResponseBody } from "@/lib/reference-guard";
import { resolvePrice, periodReturns, normalizedSeries } from "@/lib/price-resolve";

async function checkAuth() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  return null;
}

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const authError = await checkAuth();
  if (authError) return authError;

  const id = parseInt(params.id);
  const item = await prisma.investmentItem.findUnique({ where: { id } });
  if (!item || item.deletedAt) {
    return NextResponse.json({ error: "标的不存在" }, { status: 404 });
  }

  // 全量净值历史（供曲线图，基金净值历史量级小）
  const netValueHistory = await prisma.investmentNetValueHistory.findMany({
    where: { itemId: id },
    orderBy: [{ valueDate: "desc" }, { createdAt: "desc" }],
  });

  const latestNv = netValueHistory[0] ?? null;
  const latestPrice = await prisma.investmentMarketPrice.findFirst({
    where: { code: item.code },
    orderBy: { priceDate: "desc" },
  });

  const res = resolvePrice({ latestNv, latestPrice });
  const cost = Number(item.costPrice);
  const qty = Number(item.quantity);
  const marketValue = res.price == null ? null : Math.round(qty * res.price * 100) / 100;
  const costTotal = Math.round(qty * cost * 100) / 100;
  const profit = marketValue == null ? null : Math.round((marketValue - costTotal) * 100) / 100;
  const profitRate =
    marketValue == null || costTotal <= 0 ? null : Math.round(((profit as number) / costTotal) * 10000) / 100;
  const staleKind: "manual" | "none" | "fresh" =
    res.priceSource === "none" ? "none" : res.stale ? "manual" : "fresh";

  const navPoints = netValueHistory.map((h) => ({
    netValue: h.netValue.toString(),
    valueDate: h.valueDate.toISOString(),
  }));

  const enriched = {
    ...item,
    latestNetValue: latestNv?.netValue ?? null,
    latestPriceDate: res.priceDate ?? null,
    source: latestNv ? (latestNv.source === "manual" ? "manual" : "api") : latestPrice ? "api" : null,
    priceSource: res.priceSource,
    stale: staleKind,
    marketValue,
    costTotal,
    profit,
    profitRate,
  };

  return NextResponse.json({
    item: enriched,
    netValueHistory,
    // 曲线数据（升序，含归一化列）与周期收益
    series: normalizedSeries(navPoints),
    periodReturns: periodReturns(navPoints),
  });
}

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const authError = await checkAuth();
  if (authError) return authError;

  const id = parseInt(params.id);
  const body = await req.json();
  const { name, type, assetClass, quantity, costPrice, manualOverride } = body;

  const item = await prisma.investmentItem.findUnique({ where: { id } });
  if (!item || item.deletedAt) {
    return NextResponse.json({ error: "标的不存在" }, { status: 404 });
  }

  // NaN 校验，防止非法数值入库导致 500
  const qty = quantity !== undefined ? parseFloat(quantity) : undefined;
  const cprice = costPrice !== undefined ? parseFloat(costPrice) : undefined;
  if (qty !== undefined && isNaN(qty)) {
    return NextResponse.json({ error: "份额/数量必须是有效数字" }, { status: 400 });
  }
  if (cprice !== undefined && isNaN(cprice)) {
    return NextResponse.json({ error: "成本价必须是有效数字" }, { status: 400 });
  }

  const oldValue = { ...item };
  const updated = await prisma.investmentItem.update({
    where: { id },
    data: {
      ...(name !== undefined && { name }),
      ...(type !== undefined && { type }),
      ...(assetClass !== undefined && { assetClass }),
      ...(qty !== undefined && { quantity: qty }),
      ...(cprice !== undefined && { costPrice: cprice }),
      ...(manualOverride !== undefined && { manualOverride: Boolean(manualOverride) }),
    },
  });

  await recordChange(
    "investment_item",
    id,
    "UPDATE",
    oldValue,
    updated,
    `修改投资标的：${updated.name}`
  );

  return NextResponse.json({ success: true, item: updated });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const authError = await checkAuth();
  if (authError) return authError;

  const id = parseInt(params.id);
  const item = await prisma.investmentItem.findUnique({ where: { id } });
  if (!item || item.deletedAt) {
    return NextResponse.json({ error: "标的不存在" }, { status: 404 });
  }

  // P2-3 修复：统一引用保护策略（与账户删除一致）
  // 有净值历史 → 归档；无净值历史 → 物理删除；?mode=archive 强制归档
  const nvCount = await prisma.investmentNetValueHistory.count({
    where: { itemId: id },
  });

  const mode = new URL(req.url).searchParams.get("mode");
  const decision = decideReferenceAction(nvCount, mode);

  if (decision.kind === "archive") {
    // 归档时把 code 追加时间戳后缀，释放原始 code 以便重新创建
    // （@@unique([code]) 含软删记录，不改 code 会导致该代码永久无法复用）
    await prisma.investmentItem.update({
      where: { id },
      data: {
        code: `${item.code}__del${Date.now()}`,
        deletedAt: new Date(),
      },
    });

    await recordChange(
      "investment_item",
      id,
      "DELETE",
      item,
      { deletedAt: new Date(), code: `${item.code}__del${Date.now()}` },
      `归档投资标的：${item.name}（关联净值 ${nvCount} 条，数据保留）`
    );

    return NextResponse.json(guardResponseBody(decision, `标的「${item.name}」`));
  }

  // 无引用记录：物理删除（连同行情表同 code 数据，避免产生孤儿行情）
  await prisma.investmentNetValueHistory.deleteMany({ where: { itemId: id } });
  await prisma.investmentMarketPrice.deleteMany({ where: { code: item.code } });
  await prisma.investmentItem.delete({ where: { id } });

  await recordChange(
    "investment_item",
    id,
    "DELETE",
    item,
    null,
    `删除投资标的：${item.name}（无关联净值）`
  );

  return NextResponse.json(guardResponseBody(decision, `标的「${item.name}」`));
}
