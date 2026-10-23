import { prisma } from "./db";
import { Prisma } from "@prisma/client";

/**
 * 账户余额 = 期初余额 + 流水累计
 * 不存储冗余余额字段，每次计算从流水汇总
 */
export async function getAccountBalance(accountId: number): Promise<number> {
  const account = await prisma.cashAccount.findUnique({
    where: { id: accountId },
  });
  if (!account) return 0;

  const result = await prisma.cashTransaction.aggregate({
    where: {
      accountId,
      deletedAt: null,
    },
    _sum: {
      amount: true,
    },
  });

  const initial = Number(account.initialBalance);
  const sum = Number(result._sum.amount || 0);
  return initial + sum;
}

export async function getAccountsWithBalances() {
  const accounts = await prisma.cashAccount.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: "asc" },
  });

  const balances = await Promise.all(
    accounts.map(async (a) => ({
      id: a.id,
      balance: await getAccountBalance(a.id),
    }))
  );
  const balanceMap = new Map(balances.map((b) => [b.id, b.balance]));

  return accounts.map((a) => ({
    id: a.id,
    name: a.name,
    accountType: a.accountType,
    currency: a.currency,
    balance: balanceMap.get(a.id) || 0,
    createdAt: a.createdAt,
  }));
}

/**
 * 记录变更历史
 */
export async function recordChange(
  tableName: string,
  recordId: number,
  action: string,
  oldValue: any,
  newValue: any,
  summary?: string
) {
  await prisma.changeHistory.create({
    data: {
      tableName,
      recordId,
      action,
      oldValue: oldValue ? JSON.stringify(oldValue) : null,
      newValue: newValue ? JSON.stringify(newValue) : null,
      summary: summary || null,
    },
  });
}

/**
 * 转账事务：生成双流水共享 transferRelatedId
 * 转出账户：负数；转入账户：正数
 */
export async function createTransfer(params: {
  fromAccountId: number;
  toAccountId: number;
  amount: number;
  transactionDate: Date;
  description?: string;
}) {
  const { fromAccountId, toAccountId, amount, transactionDate, description } = params;

  if (fromAccountId === toAccountId) {
    throw new Error("转入转出账户不能相同");
  }
  if (amount <= 0) {
    throw new Error("转账金额必须大于0");
  }

  return prisma.$transaction(async (tx) => {
    const fromBalance = await tx.cashAccount.findUnique({
      where: { id: fromAccountId },
    });
    const toAccount = await tx.cashAccount.findUnique({
      where: { id: toAccountId },
    });

    if (!fromBalance || fromBalance.deletedAt) {
      throw new Error("转出账户不存在或已删除");
    }
    if (!toAccount || toAccount.deletedAt) {
      throw new Error("转入账户不存在或已删除");
    }

    // 计算转出账户当前余额
    const fromInitial = Number(fromBalance.initialBalance);
    const fromSum = await tx.cashTransaction.aggregate({
      where: { accountId: fromAccountId, deletedAt: null },
      _sum: { amount: true },
    });
    const fromCurrent = fromInitial + Number(fromSum._sum.amount || 0);

    if (fromCurrent < amount) {
      throw new Error(`余额不足：当前余额 ¥${fromCurrent.toFixed(2)}，转账金额 ¥${amount.toFixed(2)}`);
    }

    // 创建转出流水（负数）
    const outTransaction = await tx.cashTransaction.create({
      data: {
        accountId: fromAccountId,
        amount: new Prisma.Decimal(-amount),
        type: "transfer_out",
        category: "转账",
        transactionDate,
        description: description || `转账至 ${toAccount.name}`,
      },
    });

    // 创建转入流水（正数），关联 transferRelatedId
    const inTransaction = await tx.cashTransaction.create({
      data: {
        accountId: toAccountId,
        amount: new Prisma.Decimal(amount),
        type: "transfer_in",
        category: "转账",
        transferRelatedId: outTransaction.id,
        transactionDate,
        description: description || `转账自 ${fromBalance.name}`,
      },
    });

    // 更新转出流水的 transferRelatedId（双向关联），取更新后的完整记录回传
    const updatedOut = await tx.cashTransaction.update({
      where: { id: outTransaction.id },
      data: { transferRelatedId: inTransaction.id },
    });

    return { outTransaction: updatedOut, inTransaction };
  }, {
    timeout: 10000,
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
  });
}

/**
 * 删除/撤销转账：双端流水同步回滚
 */
export async function deleteTransfer(transferId: number) {
  return prisma.$transaction(async (tx) => {
    // 找出转账的双流水
    const transaction = await tx.cashTransaction.findFirst({
      where: {
        OR: [
          { id: transferId },
          { transferRelatedId: transferId },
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

    // 检查双方流水
    let outTx = transaction.type === "transfer_out" ? transaction : counterpart;
    let inTx = transaction.type === "transfer_in" ? transaction : counterpart;

    if (!outTx || !inTx) {
      // 如果只找到一条，通过 transferRelatedId 再查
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
      throw new Error("转账记录不完整，无法回滚");
    }

    // 软删除双方流水
    const now = new Date();
    await tx.cashTransaction.update({
      where: { id: outTx.id },
      data: { deletedAt: now },
    });
    await tx.cashTransaction.update({
      where: { id: inTx.id },
      data: { deletedAt: now },
    });

    return { outTransaction: outTx, inTransaction: inTx };
  }, {
    timeout: 10000,
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
  });
}
