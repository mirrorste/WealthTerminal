import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { recordChange } from "@/lib/balance";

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
  const item = await prisma.physicalAsset.findUnique({ where: { id } });
  if (!item || item.deletedAt) {
    return NextResponse.json({ error: "资产不存在" }, { status: 404 });
  }
  return NextResponse.json({ item });
}

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const authError = await checkAuth();
  if (authError) return authError;

  const id = parseInt(params.id);
  const item = await prisma.physicalAsset.findUnique({ where: { id } });
  if (!item || item.deletedAt) {
    return NextResponse.json({ error: "资产不存在" }, { status: 404 });
  }

  const body = await req.json();
  const { name, assetType, purchaseCost, valuation, description } = body;

  // P2-4: zod-like NaN 校验
  const pc = purchaseCost !== undefined ? parseFloat(purchaseCost) : undefined;
  const val = valuation !== undefined ? parseFloat(valuation) : undefined;
  if (pc !== undefined && isNaN(pc)) {
    return NextResponse.json({ error: "购买成本必须是有效数字" }, { status: 400 });
  }
  if (val !== undefined && isNaN(val)) {
    return NextResponse.json({ error: "当前估值必须是有效数字" }, { status: 400 });
  }

  const oldValue = { ...item };
  const updated = await prisma.physicalAsset.update({
    where: { id },
    data: {
      name: name ?? item.name,
      assetType: assetType ?? item.assetType,
      purchaseCost: pc !== undefined ? pc : item.purchaseCost,
      valuation: val !== undefined ? val : item.valuation,
      description: description !== undefined ? description : item.description,
    },
  });

  const summaryParts: string[] = [];
  if (name && name !== item.name) summaryParts.push(`名称 ${item.name} → ${name}`);
  if (valuation !== undefined && parseFloat(valuation) !== Number(item.valuation))
    summaryParts.push(`估值 ¥${Number(item.valuation).toFixed(2)} → ¥${parseFloat(valuation).toFixed(2)}`);

  await recordChange(
    "physical_asset",
    id,
    "UPDATE",
    oldValue,
    updated,
    summaryParts.length > 0 ? `修改实物资产：${summaryParts.join("，")}` : `修改实物资产：${item.name}`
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
  const item = await prisma.physicalAsset.findUnique({ where: { id } });
  if (!item || item.deletedAt) {
    return NextResponse.json({ error: "资产不存在" }, { status: 404 });
  }

  await prisma.physicalAsset.update({
    where: { id },
    data: { deletedAt: new Date() },
  });

  await recordChange(
    "physical_asset",
    id,
    "DELETE",
    item,
    null,
    `删除实物资产：${item.name}`
  );

  return NextResponse.json({ success: true });
}
