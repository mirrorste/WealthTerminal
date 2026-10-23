import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { recordChange, getAccountBalance } from "@/lib/balance";
import { Prisma } from "@prisma/client";

async function checkAuth() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  return null;
}

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const authError = await checkAuth();
  if (authError) return authError;

  const id = parseInt(params.id);
  const body = await req.json();
  const { amount, category, description, tags, transactionDate } = body;

  const transaction = await prisma.cashTransaction.findUnique({
    where: { id },
  });

  if (!transaction || transaction.deletedAt) {
    return NextResponse.json({ error: "流水不存在" }, { status: 404 });
  }

  // 转账流水修改需走转账专用接口
  if (transaction.type === "transfer_in" || transaction.type === "transfer_out") {
    return NextResponse.json(
      { error: "转账流水请使用转账修改接口" },
      { status: 400 }
    );
  }

  const oldValue = { ...transaction };

  const updated = await prisma.cashTransaction.update({
    where: { id },
    data: {
      ...(amount !== undefined && {
        amount: new Prisma.Decimal(
          transaction.type === "expense" ? -Math.abs(parseFloat(amount)) : Math.abs(parseFloat(amount))
        ),
      }),
      ...(category !== undefined && { category }),
      ...(description !== undefined && { description: description || null }),
      ...(tags !== undefined && { tags: tags || null }),
      ...(transactionDate !== undefined && { transactionDate: new Date(transactionDate) }),
    },
  });

  await recordChange(
    "cash_transaction",
    id,
    "UPDATE",
    oldValue,
    updated,
    `修改流水：${updated.category} ¥${Number(updated.amount).toFixed(2)}`
  );

  return NextResponse.json({ success: true, transaction: updated });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const authError = await checkAuth();
  if (authError) return authError;

  const id = parseInt(params.id);
  const transaction = await prisma.cashTransaction.findUnique({
    where: { id },
  });

  if (!transaction || transaction.deletedAt) {
    return NextResponse.json({ error: "流水不存在" }, { status: 404 });
  }

  // 转账流水应通过专门的转账删除接口处理
  if (transaction.type === "transfer_in" || transaction.type === "transfer_out") {
    return NextResponse.json(
      { error: "转账流水请使用转账撤销接口" },
      { status: 400 }
    );
  }

  await prisma.cashTransaction.update({
    where: { id },
    data: { deletedAt: new Date() },
  });

  await recordChange(
    "cash_transaction",
    id,
    "DELETE",
    transaction,
    { deletedAt: new Date() },
    `删除流水：${transaction.category} ¥${Number(transaction.amount).toFixed(2)}`
  );

  return NextResponse.json({ success: true });
}
