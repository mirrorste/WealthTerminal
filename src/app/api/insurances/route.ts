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



export async function GET() {
  const authError = await checkAuth();
  if (authError) return authError;

  try {
    const items = await prisma.insurance.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
    });
    // 返回脱敏后的保单号
    const masked = items.map((it) => ({
      ...it,
      policyNo: it.policyNo ? maskSensitive(it.policyNo) : null,
    }));
    return NextResponse.json({ items: masked });
  } catch (e: any) {
    return NextResponse.json({ error: "服务器内部错误，请稍后重试" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authError = await checkAuth();
  if (authError) return authError;

  try {
    const body = await req.json();
    const { name, policyType, coverage, cashValue, premium, nextDueDate, policyNo } = body;

    if (!name || !policyType) {
      return NextResponse.json(
        { error: "保单名称和类型必填" },
        { status: 400 }
      );
    }

    if (!["protection", "savings"].includes(policyType)) {
      return NextResponse.json(
        { error: "保单类型必须是 protection（保障型）或 savings（储蓄型）" },
        { status: 400 }
      );
    }

    const cov = coverage ? parseFloat(coverage) : 0;
    const cv = cashValue ? parseFloat(cashValue) : 0;
    const pm = premium ? parseFloat(premium) : 0;
    if (isNaN(cov) || isNaN(cv) || isNaN(pm)) {
      return NextResponse.json(
        { error: "保额/现金价值/保费必须是有效数字" },
        { status: 400 }
      );
    }

    const result = await prisma.insurance.create({
      data: {
        name,
        policyType,
        coverage: cov,
        cashValue: cv,
        premium: pm,
        nextDueDate: nextDueDate ? new Date(nextDueDate) : null,
        policyNo: policyNo ? maskSensitive(policyNo) : null,
      },
    });

    await recordChange(
      "insurance",
      result.id,
      "CREATE",
      null,
      { name, policyType, coverage, cashValue },
      `新增保单：${name}（${policyType === "protection" ? "保障型" : "储蓄型"}）`
    );

    return NextResponse.json({ success: true, item: result });
  } catch (e: any) {
    return NextResponse.json({ error: "服务器内部错误，请稍后重试" }, { status: 500 });
  }
}
