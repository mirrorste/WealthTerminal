import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";

async function checkAuth() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  return null;
}

export async function GET(req: NextRequest) {
  const authError = await checkAuth();
  if (authError) return authError;

  const url = new URL(req.url);
  const year = parseInt(url.searchParams.get("year") || new Date().getFullYear().toString());
  const month = url.searchParams.get("month");

  try {
    const where: any = {
      deletedAt: null,
      type: { in: ["income", "expense"] },
      // 校准流水（category="校准"）只用于账实校准，不计入收支报表
      category: { not: "校准" },
    };

    if (month) {
      const m = parseInt(month);
      const start = new Date(year, m - 1, 1);
      const end = new Date(year, m, 1);
      where.transactionDate = { gte: start, lt: end };
    } else {
      const start = new Date(year, 0, 1);
      const end = new Date(year + 1, 0, 1);
      where.transactionDate = { gte: start, lt: end };
    }

    const transactions = await prisma.cashTransaction.findMany({
      where,
      orderBy: { transactionDate: "desc" },
      include: {
        account: { select: { name: true } },
      },
    });

    // 汇总计算
    let totalIncome = 0;
    let totalExpense = 0;
    const categoryMap = new Map<string, { income: number; expense: number }>();
    const monthlyMap = new Map<number, { income: number; expense: number }>();

    for (const tx of transactions) {
      const amt = Number(tx.amount);
      const absAmt = Math.abs(amt);
      const cat = tx.category || "未分类";
      const m = new Date(tx.transactionDate).getMonth() + 1;

      if (!categoryMap.has(cat)) {
        categoryMap.set(cat, { income: 0, expense: 0 });
      }
      const catData = categoryMap.get(cat)!;

      if (!monthlyMap.has(m)) {
        monthlyMap.set(m, { income: 0, expense: 0 });
      }
      const monthData = monthlyMap.get(m)!;

      if (tx.type === "income") {
        totalIncome += absAmt;
        catData.income += absAmt;
        monthData.income += absAmt;
      } else {
        totalExpense += absAmt;
        catData.expense += absAmt;
        monthData.expense += absAmt;
      }
    }

    const categories = Array.from(categoryMap.entries()).map(([name, data]) => ({
      name,
      ...data,
    }));

    const monthly = Array.from(monthlyMap.entries()).map(([month, data]) => ({
      month,
      ...data,
    })).sort((a, b) => a.month - b.month);

    // 补齐12个月
    const fullMonthly = [];
    for (let m = 1; m <= 12; m++) {
      const found = monthly.find((x) => x.month === m);
      fullMonthly.push(found || { month: m, income: 0, expense: 0 });
    }

    return NextResponse.json({
      totalIncome,
      totalExpense,
      net: totalIncome - totalExpense,
      categories,
      monthly: fullMonthly,
      transactions: transactions.slice(0, 50),
    });
  } catch (e: any) {
    return NextResponse.json({ error: "服务器内部错误，请稍后重试" }, { status: 500 });
  }
}
