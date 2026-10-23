import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { recordChange } from "@/lib/balance";
import { Prisma } from "@prisma/client";
import { z } from "zod";

async function checkAuth() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  return null;
}

const transactionSchema = z.object({
  accountId: z.number().int().positive(),
  amount: z.number().positive("金额必须大于 0"),
  type: z.enum(["income", "expense"], {
    errorMap: () => ({ message: "类型必须是 income 或 expense" }),
  }),
  category: z.string().min(1, "分类必填"),
  transactionDate: z.string().optional(),
  description: z.string().optional(),
  tags: z.string().optional(),
});

export async function GET(req: NextRequest) {
  const authError = await checkAuth();
  if (authError) return authError;

  const url = new URL(req.url);
  const accountId = url.searchParams.get("accountId");
  const limit = parseInt(url.searchParams.get("limit") || "100");

  const where: any = { deletedAt: null };
  if (accountId) where.accountId = parseInt(accountId);

  const transactions = await prisma.cashTransaction.findMany({
    where,
    orderBy: { transactionDate: "desc" },
    take: limit,
    include: {
      account: { select: { name: true, accountType: true } },
    },
  });

  return NextResponse.json({ transactions });
}

export async function POST(req: NextRequest) {
  const authError = await checkAuth();
  if (authError) return authError;

  try {
    const rawBody = await req.json();
    // Coerce accountId and amount to numbers
    const body = {
      ...rawBody,
      accountId: typeof rawBody.accountId === "string" ? parseInt(rawBody.accountId) : rawBody.accountId,
      amount: typeof rawBody.amount === "string" ? parseFloat(rawBody.amount) : rawBody.amount,
    };

    const parseResult = transactionSchema.safeParse(body);
    if (!parseResult.success) {
      const errors = parseResult.error.issues.map((i) => i.message);
      return NextResponse.json({ error: errors.join("；") }, { status: 400 });
    }

    const { accountId, amount, type, category, transactionDate, description, tags } = parseResult.data;

    const account = await prisma.cashAccount.findUnique({
      where: { id: accountId },
    });
    if (!account || account.deletedAt) {
      return NextResponse.json({ error: "账户不存在" }, { status: 400 });
    }

    const finalAmount = type === "expense" ? -Math.abs(amount) : Math.abs(amount);

    const transaction = await prisma.cashTransaction.create({
      data: {
        accountId,
        amount: new Prisma.Decimal(finalAmount),
        type,
        category,
        transactionDate: new Date(transactionDate || new Date()),
        description: description || null,
        tags: tags || null,
      },
    });

    await recordChange(
      "cash_transaction",
      transaction.id,
      "CREATE",
      null,
      { accountId, amount: finalAmount, type, category },
      `新增流水：${type === "expense" ? "-" : "+"}¥${Math.abs(finalAmount).toFixed(2)} · ${category}`
    );

    return NextResponse.json({ success: true, transaction });
  } catch (e: any) {
    return NextResponse.json({ error: "服务器内部错误，请稍后重试" }, { status: 500 });
  }
}
