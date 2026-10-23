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
    const configs = await prisma.assetTargetConfig.findMany({
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json({ configs });
  } catch (e: any) {
    return NextResponse.json({ error: "服务器内部错误，请稍后重试" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authError = await checkAuth();
  if (authError) return authError;

  try {
    const body = await req.json();
    const { assetClass, targetPercent } = body;

    if (!assetClass || targetPercent === undefined) {
      return NextResponse.json(
        { error: "资产大类和目标占比必填" },
        { status: 400 }
      );
    }

    const tp = parseFloat(targetPercent);
    if (tp < 0 || tp > 100) {
      return NextResponse.json(
        { error: "目标占比必须在 0~100 之间" },
        { status: 400 }
      );
    }

    // 如果已存在则更新，否则创建
    const existing = await prisma.assetTargetConfig.findFirst({
      where: { assetClass },
    });

    let result;
    if (existing) {
      result = await prisma.assetTargetConfig.update({
        where: { id: existing.id },
        data: { targetPercent: tp },
      });
      await recordChange(
        "asset_target_config",
        result.id,
        "UPDATE",
        existing,
        result,
        `更新目标配置：${assetClass} ${Number(existing.targetPercent).toFixed(1)}% → ${tp.toFixed(1)}%`
      );
    } else {
      result = await prisma.assetTargetConfig.create({
        data: { assetClass, targetPercent: tp },
      });
      await recordChange(
        "asset_target_config",
        result.id,
        "CREATE",
        null,
        result,
        `新增目标配置：${assetClass} ${tp.toFixed(1)}%`
      );
    }

    return NextResponse.json({ success: true, config: result });
  } catch (e: any) {
    return NextResponse.json({ error: "服务器内部错误，请稍后重试" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const authError = await checkAuth();
  if (authError) return authError;

  try {
    const { searchParams } = new URL(req.url);
    const id = parseInt(searchParams.get("id") || "");
    if (!id) {
      return NextResponse.json({ error: "缺少 id 参数" }, { status: 400 });
    }

    const existing = await prisma.assetTargetConfig.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "配置不存在" }, { status: 404 });
    }

    await prisma.assetTargetConfig.delete({ where: { id } });
    await recordChange(
      "asset_target_config",
      id,
      "DELETE",
      existing,
      null,
      `删除目标配置：${existing.assetClass}`
    );

    return NextResponse.json({ success: true });
  } catch (e: any) {
    return NextResponse.json({ error: "服务器内部错误，请稍后重试" }, { status: 500 });
  }
}
