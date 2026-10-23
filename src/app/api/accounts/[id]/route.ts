import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { getAccountBalance, recordChange } from "@/lib/balance";
import { decideReferenceAction, guardResponseBody } from "@/lib/reference-guard";
import { Prisma } from "@prisma/client";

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
  const account = await prisma.cashAccount.findUnique({
    where: { id },
  });

  if (!account || account.deletedAt) {
    return NextResponse.json({ error: "账户不存在" }, { status: 404 });
  }

  const balance = await getAccountBalance(id);
  return NextResponse.json({ account: { ...account, balance } });
}

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const authError = await checkAuth();
  if (authError) return authError;

  const id = parseInt(params.id);
  const body = await req.json();
  const { name, accountType, currency, calibrateAmount } = body;

  const account = await prisma.cashAccount.findUnique({ where: { id } });
  if (!account || account.deletedAt) {
    return NextResponse.json({ error: "账户不存在" }, { status: 404 });
  }

  const result = await prisma.$transaction(async (tx) => {
    const oldValue = { ...account };

    if (calibrateAmount !== undefined && calibrateAmount !== null) {
      // 校准：生成校准差额流水
      const currentBalance = await (async () => {
        const sum = await tx.cashTransaction.aggregate({
          where: { accountId: id, deletedAt: null },
          _sum: { amount: true },
        });
        return Number(account.initialBalance) + Number(sum._sum.amount || 0);
      })();

      const actualBalance = parseFloat(calibrateAmount);
      const diff = actualBalance - currentBalance;

      if (Math.abs(diff) > 0.001) {
        const calTx = await tx.cashTransaction.create({
          data: {
            accountId: id,
            amount: new Prisma.Decimal(diff),
            type: diff > 0 ? "income" : "expense",
            category: "校准",
            transactionDate: new Date(),
            description: `校准：账实差额 ¥${diff.toFixed(2)}`,
          },
        });

        // P1-2 校准留痕
        await tx.changeHistory.create({
          data: {
            tableName: "cash_account",
            recordId: id,
            action: "calibrate",
            oldValue: JSON.stringify({ balance: currentBalance }),
            newValue: JSON.stringify({ balance: actualBalance }),
            summary: `校准：原余额 ¥${currentBalance.toFixed(2)} → 新余额 ¥${actualBalance.toFixed(2)}，差额 ¥${diff.toFixed(2)}`,
          },
        });
      }
    }

    const updated = await tx.cashAccount.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(accountType && { accountType }),
        ...(currency && { currency }),
      },
    });

    return { oldValue, updated };
  });

  await recordChange(
    "cash_account",
    id,
    "UPDATE",
    result.oldValue,
    result.updated,
    `更新账户：${result.updated.name}`
  );

  return NextResponse.json({ success: true, account: result.updated });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const authError = await checkAuth();
  if (authError) return authError;

  const id = parseInt(params.id);

  // P2-3 修复：统一引用保护策略（与投资标的删除一致）
  // 有流水 → 归档（软删除）；无流水 → 物理删除；?mode=archive 强制归档
  const txCount = await prisma.cashTransaction.count({
    where: { accountId: id, deletedAt: null },
  });

  const account = await prisma.cashAccount.findUnique({ where: { id } });
  if (!account || account.deletedAt) {
    return NextResponse.json({ error: "账户不存在" }, { status: 404 });
  }

  const mode = new URL(req.url).searchParams.get("mode");
  const decision = decideReferenceAction(txCount, mode);

  if (decision.kind === "archive") {
    await prisma.cashAccount.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    await recordChange(
      "cash_account",
      id,
      "DELETE",
      account,
      { deletedAt: new Date() },
      `归档账户：${account.name}（关联流水 ${txCount} 条，数据保留）`
    );

    return NextResponse.json(guardResponseBody(decision, `账户「${account.name}」`));
  }

  // 无引用记录：物理删除
  await prisma.cashAccount.delete({ where: { id } });

  await recordChange(
    "cash_account",
    id,
    "DELETE",
    account,
    null,
    `删除账户：${account.name}（无关联流水）`
  );

  return NextResponse.json(guardResponseBody(decision, `账户「${account.name}」`));
}
