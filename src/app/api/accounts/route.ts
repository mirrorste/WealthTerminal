import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { getAccountsWithBalances, recordChange } from "@/lib/balance";
import { Prisma } from "@prisma/client";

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
    const accounts = await getAccountsWithBalances();
    return NextResponse.json({ accounts });
  } catch (e: any) {
    return NextResponse.json({ error: "服务器内部错误，请稍后重试" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authError = await checkAuth();
  if (authError) return authError;

  try {
    const body = await req.json();
    const { name, accountType, currency, initialBalance } = body;

    if (!name || !accountType) {
      return NextResponse.json(
        { error: "账户名称和类型必填" },
        { status: 400 }
      );
    }

    const parsedInitial = parseFloat(initialBalance);
    if (initialBalance !== undefined && initialBalance !== null && initialBalance !== "" && isNaN(parsedInitial)) {
      return NextResponse.json(
        { error: "期初余额必须是有效数字" },
        { status: 400 }
      );
    }
    const balance = parsedInitial || 0;

    // 创建账户。initialBalance 字段就是期初余额，余额公式 = initialBalance + SUM(transactions)
    // 不再生成额外的期初流水，避免重复计算
    const result = await prisma.cashAccount.create({
      data: {
        name,
        accountType,
        currency: currency || "CNY",
        initialBalance: new Prisma.Decimal(balance),
      },
    });

    await recordChange(
      "cash_account",
      result.id,
      "CREATE",
      null,
      { name, accountType, initialBalance: balance },
      `创建账户：${name}（初始余额 ¥${balance}）`
    );

    return NextResponse.json({ success: true, account: result });
  } catch (e: any) {
    return NextResponse.json({ error: "服务器内部错误，请稍后重试" }, { status: 500 });
  }
}
