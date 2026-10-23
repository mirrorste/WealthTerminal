import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { createTransfer, deleteTransfer, recordChange } from "@/lib/balance";
import { prisma } from "@/lib/db";
import { Prisma } from "@prisma/client";

async function checkAuth() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  return null;
}

// 区分业务错误（余额不足、同账户等，错误码非 P 开头）与 Prisma/系统错误（P 开头错误码），
// 避免 catch 一刀切吞掉业务错误信息
function errorResponse(e: any) {
  const isPrismaError = e && typeof e.code === "string" && e.code.startsWith("P");
  if (isPrismaError) {
    console.error("Transfer prisma error:", e);
    return NextResponse.json({ error: "服务器内部错误，请稍后重试" }, { status: 500 });
  }
  const message = e?.message || "操作失败，请重试";
  return NextResponse.json({ error: message }, { status: 400 });
}

export async function POST(req: NextRequest) {
  const authError = await checkAuth();
  if (authError) return authError;

  try {
    const body = await req.json();
    const { fromAccountId, toAccountId, amount, transactionDate, description } = body;

    if (!fromAccountId || !toAccountId || !amount) {
      return NextResponse.json(
        { error: "转出/转入账户和金额必填" },
        { status: 400 }
      );
    }

    const amountNum = parseFloat(amount);
    if (amountNum <= 0) {
      return NextResponse.json(
        { error: "转账金额必须大于0" },
        { status: 400 }
      );
    }

    const result = await createTransfer({
      fromAccountId: parseInt(fromAccountId),
      toAccountId: parseInt(toAccountId),
      amount: amountNum,
      transactionDate: new Date(transactionDate || new Date()),
      description,
    });

    await recordChange(
      "cash_transaction",
      result.outTransaction.id,
      "CREATE",
      null,
      { fromAccountId, toAccountId, amount: amountNum },
      `转账 ¥${amountNum.toFixed(2)}（流水#${result.outTransaction.id} / #${result.inTransaction.id}）`
    );

    return NextResponse.json({
      success: true,
      outTransaction: result.outTransaction,
      inTransaction: result.inTransaction,
    });
  } catch (e: any) {
    return errorResponse(e);
  }
}

export async function PUT(req: NextRequest) {
  const authError = await checkAuth();
  if (authError) return authError;

  try {
    const body = await req.json();
    const { id, amount, description } = body;

    if (!id || amount === undefined) {
      return NextResponse.json(
        { error: "流水ID和新金额必填" },
        { status: 400 }
      );
    }

    const newAmount = parseFloat(amount);
    if (newAmount <= 0 || isNaN(newAmount)) {
      return NextResponse.json(
        { error: "转账金额必须大于0" },
        { status: 400 }
      );
    }

    const txId = parseInt(id);

    const result = await prisma.$transaction(async (tx) => {
      // 找到当前转账流水
      const transaction = await tx.cashTransaction.findFirst({
        where: {
          OR: [
            { id: txId },
            { transferRelatedId: txId },
          ],
          type: { in: ["transfer_in", "transfer_out"] },
          deletedAt: null,
        },
      });

      if (!transaction) {
        throw new Error("转账记录不存在");
      }

      // 找到对应流水
      const counterpart = transaction.transferRelatedId
        ? await tx.cashTransaction.findUnique({ where: { id: transaction.transferRelatedId } })
        : null;

      let outTx = transaction.type === "transfer_out" ? transaction : counterpart;
      let inTx = transaction.type === "transfer_in" ? transaction : counterpart;

      if (!outTx || !inTx) {
        const allRelated = await tx.cashTransaction.findMany({
          where: {
            OR: [
              { id: transaction.id },
              { id: counterpart?.id || -1 },
              { transferRelatedId: transaction.id },
              { transferRelatedId: counterpart?.id || -1 },
            ],
            type: { in: ["transfer_in", "transfer_out"] },
            deletedAt: null,
          },
        });
        outTx = allRelated.find((t) => t.type === "transfer_out") || null;
        inTx = allRelated.find((t) => t.type === "transfer_in") || null;
      }

      if (!outTx || !inTx) {
        throw new Error("转账记录不完整，无法修改");
      }

      const oldAmount = Math.abs(Number(outTx.amount));
      const fromAccountId = outTx.accountId;
      const toAccountId = inTx.accountId;

      // 如果金额增加，检查转出账户余额是否足够
      if (newAmount > oldAmount) {
        const fromAccount = await tx.cashAccount.findUnique({
          where: { id: fromAccountId },
        });
        if (!fromAccount) throw new Error("转出账户不存在");

        const fromInitial = Number(fromAccount.initialBalance);
        const fromSum = await tx.cashTransaction.aggregate({
          where: { accountId: fromAccountId, deletedAt: null },
          _sum: { amount: true },
        });
        const fromCurrent = fromInitial + Number(fromSum._sum.amount || 0);
        const extraNeeded = newAmount - oldAmount;

        if (fromCurrent < extraNeeded) {
          throw new Error(
            `余额不足：当前余额 ¥${fromCurrent.toFixed(2)}，需额外 ¥${extraNeeded.toFixed(2)}`
          );
        }
      }

      // 更新转出流水金额
      const updatedOut = await tx.cashTransaction.update({
        where: { id: outTx.id },
        data: {
          amount: new Prisma.Decimal(-newAmount),
          ...(description !== undefined && { description: description || `转账至账户#${toAccountId}` }),
        },
      });

      // 更新转入流水金额
      const updatedIn = await tx.cashTransaction.update({
        where: { id: inTx.id },
        data: {
          amount: new Prisma.Decimal(newAmount),
          ...(description !== undefined && { description: description || `转账自账户#${fromAccountId}` }),
        },
      });

      return { outTransaction: updatedOut, inTransaction: updatedIn, oldAmount, newAmount };
    }, {
      timeout: 10000,
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });

    await recordChange(
      "cash_transaction",
      result.outTransaction.id,
      "UPDATE",
      { amount: -result.oldAmount },
      { amount: -result.newAmount },
      `修改转账金额：¥${result.oldAmount.toFixed(2)} → ¥${result.newAmount.toFixed(2)}`
    );

    return NextResponse.json({
      success: true,
      outTransaction: result.outTransaction,
      inTransaction: result.inTransaction,
    });
  } catch (e: any) {
    return errorResponse(e);
  }
}

export async function DELETE(req: NextRequest) {
  const authError = await checkAuth();
  if (authError) return authError;

  try {
    const url = new URL(req.url);
    const id = parseInt(url.searchParams.get("id") || "");

    if (!id) {
      return NextResponse.json({ error: "缺少流水ID" }, { status: 400 });
    }

    const result = await deleteTransfer(id);

    await recordChange(
      "cash_transaction",
      result.outTransaction.id,
      "DELETE",
      result.outTransaction,
      null,
      `撤销转账：双方流水已回滚`
    );

    return NextResponse.json({ success: true });
  } catch (e: any) {
    return errorResponse(e);
  }
}
