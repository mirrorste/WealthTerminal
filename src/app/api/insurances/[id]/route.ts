import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { maskSensitive } from "@/lib/mask";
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
  const item = await prisma.insurance.findUnique({ where: { id } });
  if (!item || item.deletedAt) {
    return NextResponse.json({ error: "保单不存在" }, { status: 404 });
  }
  return NextResponse.json({
    item: { ...item, policyNo: item.policyNo ? maskSensitive(item.policyNo) : null },
  });
}

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const authError = await checkAuth();
  if (authError) return authError;

  const id = parseInt(params.id);
  const item = await prisma.insurance.findUnique({ where: { id } });
  if (!item || item.deletedAt) {
    return NextResponse.json({ error: "保单不存在" }, { status: 404 });
  }

  const body = await req.json();
  const { name, policyType, coverage, cashValue, premium, nextDueDate, policyNo } = body;

  // P2-4: zod-like NaN 校验
  const cov = coverage !== undefined ? parseFloat(coverage) : undefined;
  const cv = cashValue !== undefined ? parseFloat(cashValue) : undefined;
  const prem = premium !== undefined ? parseFloat(premium) : undefined;
  if (cov !== undefined && isNaN(cov)) {
    return NextResponse.json({ error: "保额必须是有效数字" }, { status: 400 });
  }
  if (cv !== undefined && isNaN(cv)) {
    return NextResponse.json({ error: "现金价值必须是有效数字" }, { status: 400 });
  }
  if (prem !== undefined && isNaN(prem)) {
    return NextResponse.json({ error: "保费必须是有效数字" }, { status: 400 });
  }

  const oldValue = { ...item };
  const updated = await prisma.insurance.update({
    where: { id },
    data: {
      name: name ?? item.name,
      policyType: policyType ?? item.policyType,
      coverage: cov !== undefined ? cov : item.coverage,
      cashValue: cv !== undefined ? cv : item.cashValue,
      premium: prem !== undefined ? prem : item.premium,
      nextDueDate: nextDueDate !== undefined ? (nextDueDate ? new Date(nextDueDate) : null) : item.nextDueDate,
      policyNo: policyNo !== undefined ? (policyNo ? maskSensitive(policyNo) : null) : item.policyNo,
    },
  });

  const summaryParts: string[] = [];
  if (name && name !== item.name) summaryParts.push(`名称 ${item.name} → ${name}`);
  if (cashValue !== undefined && parseFloat(cashValue) !== Number(item.cashValue))
    summaryParts.push(`现金价值 ¥${Number(item.cashValue).toFixed(2)} → ¥${parseFloat(cashValue).toFixed(2)}`);

  await recordChange(
    "insurance",
    id,
    "UPDATE",
    oldValue,
    updated,
    summaryParts.length > 0 ? `修改保单：${summaryParts.join("，")}` : `修改保单：${item.name}`
  );

  return NextResponse.json({
    success: true,
    item: { ...updated, policyNo: updated.policyNo ? maskSensitive(updated.policyNo) : null },
  });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const authError = await checkAuth();
  if (authError) return authError;

  const id = parseInt(params.id);
  const item = await prisma.insurance.findUnique({ where: { id } });
  if (!item || item.deletedAt) {
    return NextResponse.json({ error: "保单不存在" }, { status: 404 });
  }

  await prisma.insurance.update({
    where: { id },
    data: { deletedAt: new Date() },
  });

  await recordChange(
    "insurance",
    id,
    "DELETE",
    item,
    null,
    `删除保单：${item.name}`
  );

  return NextResponse.json({ success: true });
}
