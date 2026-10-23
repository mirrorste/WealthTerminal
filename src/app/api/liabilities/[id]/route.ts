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
  const item = await prisma.liability.findUnique({ where: { id } });
  if (!item || item.deletedAt) {
    return NextResponse.json({ error: "负债不存在" }, { status: 404 });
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
  const item = await prisma.liability.findUnique({ where: { id } });
  if (!item || item.deletedAt) {
    return NextResponse.json({ error: "负债不存在" }, { status: 404 });
  }

  const body = await req.json();
  const { name, liabilityType, principal, monthlyPayment, interestRate, nextDueDate } = body;

  // P2-4: zod-like NaN 校验
  const prin = principal !== undefined ? parseFloat(principal) : undefined;
  const mp = monthlyPayment !== undefined ? parseFloat(monthlyPayment) : undefined;
  const ir = interestRate !== undefined ? (interestRate ? parseFloat(interestRate) : undefined) : undefined;
  if (prin !== undefined && isNaN(prin)) {
    return NextResponse.json({ error: "剩余本金必须是有效数字" }, { status: 400 });
  }
  if (mp !== undefined && isNaN(mp)) {
    return NextResponse.json({ error: "月供必须是有效数字" }, { status: 400 });
  }
  if (ir !== undefined && isNaN(ir)) {
    return NextResponse.json({ error: "利率必须是有效数字" }, { status: 400 });
  }

  const oldValue = { ...item };
  const updated = await prisma.liability.update({
    where: { id },
    data: {
      name: name ?? item.name,
      liabilityType: liabilityType ?? item.liabilityType,
      principal: prin !== undefined ? prin : item.principal,
      monthlyPayment: mp !== undefined ? mp : item.monthlyPayment,
      interestRate: ir !== undefined ? ir : item.interestRate,
      nextDueDate: nextDueDate !== undefined ? (nextDueDate ? new Date(nextDueDate) : null) : item.nextDueDate,
    },
  });

  const summaryParts: string[] = [];
  if (name && name !== item.name) summaryParts.push(`名称 ${item.name} → ${name}`);
  if (principal !== undefined && parseFloat(principal) !== Number(item.principal))
    summaryParts.push(`剩余本金 ¥${Number(item.principal).toFixed(2)} → ¥${parseFloat(principal).toFixed(2)}`);

  await recordChange(
    "liability",
    id,
    "UPDATE",
    oldValue,
    updated,
    summaryParts.length > 0 ? `修改负债：${summaryParts.join("，")}` : `修改负债：${item.name}`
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
  const item = await prisma.liability.findUnique({ where: { id } });
  if (!item || item.deletedAt) {
    return NextResponse.json({ error: "负债不存在" }, { status: 404 });
  }

  await prisma.liability.update({
    where: { id },
    data: { deletedAt: new Date() },
  });

  await recordChange(
    "liability",
    id,
    "DELETE",
    item,
    null,
    `删除负债：${item.name}`
  );

  return NextResponse.json({ success: true });
}
