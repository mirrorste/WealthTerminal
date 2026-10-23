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
    const items = await prisma.liability.findMany({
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
    const { name, liabilityType, principal, monthlyPayment, interestRate, nextDueDate } = body;

    if (!name || !liabilityType) {
      return NextResponse.json(
        { error: "负债名称和类型必填" },
        { status: 400 }
      );
    }

    const pl = principal ? parseFloat(principal) : 0;
    const mp = monthlyPayment ? parseFloat(monthlyPayment) : 0;
    const ir = interestRate ? parseFloat(interestRate) : null;
    if (isNaN(pl) || isNaN(mp) || (ir !== null && isNaN(ir))) {
      return NextResponse.json(
        { error: "剩余本金/月供/利率必须是有效数字" },
        { status: 400 }
      );
    }

    const result = await prisma.liability.create({
      data: {
        name,
        liabilityType,
        principal: pl,
        monthlyPayment: mp,
        interestRate: ir,
        nextDueDate: nextDueDate ? new Date(nextDueDate) : null,
      },
    });

    await recordChange(
      "liability",
      result.id,
      "CREATE",
      null,
      { name, liabilityType, principal, monthlyPayment },
      `新增负债：${name}（${liabilityType}）`
    );

    return NextResponse.json({ success: true, item: result });
  } catch (e: any) {
    return NextResponse.json({ error: "服务器内部错误，请稍后重试" }, { status: 500 });
  }
}
