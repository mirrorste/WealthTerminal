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

export async function GET() {
  const authError = await checkAuth();
  if (authError) return authError;

  try {
    const items = await prisma.physicalAsset.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ items });
  } catch (e: any) {
    return NextResponse.json({ error: "服务器内部错误，请稍后重试" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authError = await checkAuth();
  if (authError) return authError;

  try {
    const body = await req.json();
    const { name, assetType, purchaseCost, valuation, description } = body;

    if (!name || !assetType) {
      return NextResponse.json(
        { error: "资产名称和类型必填" },
        { status: 400 }
      );
    }

    const pc = purchaseCost ? parseFloat(purchaseCost) : 0;
    const val = valuation ? parseFloat(valuation) : pc;
    if (isNaN(pc) || isNaN(val)) {
      return NextResponse.json(
        { error: "购买成本/当前估值必须是有效数字" },
        { status: 400 }
      );
    }

    const result = await prisma.physicalAsset.create({
      data: {
        name,
        assetType,
        purchaseCost: pc,
        valuation: val,
        description: description || null,
      },
    });

    await recordChange(
      "physical_asset",
      result.id,
      "CREATE",
      null,
      { name, assetType, purchaseCost: pc, valuation: val },
      `新增实物资产：${name}（${assetType}）`
    );

    return NextResponse.json({ success: true, item: result });
  } catch (e: any) {
    return NextResponse.json({ error: "服务器内部错误，请稍后重试" }, { status: 500 });
  }
}
