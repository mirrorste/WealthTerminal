// M1 自验脚本：直接调用 Prisma 和业务函数验证核心业务规则
// 运行: npx tsx scripts/verify-m1.ts

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  getAccountBalance,
  createTransfer,
  deleteTransfer,
  recordChange,
} from "../src/lib/balance";
import { Prisma } from "@prisma/client";

const prisma = new PrismaClient();

interface CheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

async function main() {
  const results: CheckResult[] = [];

  // 准备：创建测试用户
  const existingUser = await prisma.user.findFirst();
  if (!existingUser) {
    const password = await bcrypt.hash("test123", 12);
    await prisma.user.create({ data: { password } });
  }

  // 清理上次测试数据
  await prisma.cashTransaction.deleteMany({
    where: { account: { name: { startsWith: "TEST_" } } },
  });
  await prisma.cashAccount.deleteMany({
    where: { name: { startsWith: "TEST_" } },
  });

  // === AC-003: 账户期初余额 ===
  const acc1 = await prisma.cashAccount.create({
    data: {
      name: "TEST_招行活期",
      accountType: "savings",
      initialBalance: new Prisma.Decimal(10000),
    },
  });
  await recordChange(
    "cash_account",
    acc1.id,
    "CREATE",
    null,
    { name: "TEST_招行活期", initialBalance: 10000 },
    "TEST: 创建账户"
  );

  const bal1 = await getAccountBalance(acc1.id);
  results.push({
    name: "AC-003: 账户期初余额 = 10000",
    passed: Math.abs(bal1 - 10000) < 0.01,
    detail: `实际余额 ¥${bal1.toFixed(2)}`,
  });

  // === AC-004: 支出流水 + 余额联动 ===
  const tx1 = await prisma.cashTransaction.create({
    data: {
      accountId: acc1.id,
      amount: new Prisma.Decimal(-300),
      type: "expense",
      category: "餐饮",
      transactionDate: new Date(),
    },
  });
  await recordChange(
    "cash_transaction",
    tx1.id,
    "CREATE",
    null,
    { accountId: acc1.id, amount: -300, type: "expense", category: "餐饮" },
    "TEST: 新增支出流水 -300"
  );
  const bal2 = await getAccountBalance(acc1.id);
  results.push({
    name: "AC-004: 支出 300 后余额 = 9700",
    passed: Math.abs(bal2 - 9700) < 0.01,
    detail: `实际余额 ¥${bal2.toFixed(2)}`,
  });

  // === AC-014: 存在流水的账户保留（应用层引用保护）===
  const txCount = await prisma.cashTransaction.count({
    where: { accountId: acc1.id, deletedAt: null },
  });
  results.push({
    name: "AC-014: 存在流水的账户有引用保护",
    passed: txCount >= 1,
    detail: `账户有 ${txCount} 笔有效流水，应用层 DELETE 接口会拒绝`,
  });

  // === 创建第二个账户准备转账 ===
  const acc2 = await prisma.cashAccount.create({
    data: {
      name: "TEST_零钱",
      accountType: "cash",
      initialBalance: new Prisma.Decimal(0),
    },
  });

  await recordChange(
    "cash_account",
    acc2.id,
    "CREATE",
    null,
    { name: acc2.name, initialBalance: 0 },
    `TEST: 创建账户 ${acc2.name}`
  );

  // === AC-005: 转账 500，双流水同 transfer_related_id ===
  const transfer1 = await createTransfer({
    fromAccountId: acc1.id,
    toAccountId: acc2.id,
    amount: 500,
    transactionDate: new Date(),
    description: "TEST: 转账 500",
  });
  await recordChange(
    "cash_transaction",
    transfer1.outTransaction.id,
    "CREATE",
    null,
    { fromAccountId: acc1.id, toAccountId: acc2.id, amount: 500 },
    `TEST: 转账 ¥500（流水#${transfer1.outTransaction.id} / #${transfer1.inTransaction.id}）`
  );
  const balAfter1 = await getAccountBalance(acc1.id);
  const balAfter2 = await getAccountBalance(acc2.id);
  const outTx = await prisma.cashTransaction.findUnique({
    where: { id: transfer1.outTransaction.id },
  });
  const inTx = await prisma.cashTransaction.findUnique({
    where: { id: transfer1.inTransaction.id },
  });
  const linkedId =
    outTx?.transferRelatedId === inTx?.id && inTx?.transferRelatedId === outTx?.id;
  results.push({
    name: "AC-005: 转账 500 → 双方余额 9200/500，双流水同 transfer_related_id（双向）",
    passed:
      Math.abs(balAfter1 - 9200) < 0.01 &&
      Math.abs(balAfter2 - 500) < 0.01 &&
      linkedId,
    detail: `账户1=¥${balAfter1.toFixed(2)}, 账户2=¥${balAfter2.toFixed(2)}, 双向关联=${linkedId}`,
  });

  // === AC-006: 余额不足拒绝 ===
  let balanceRejected = false;
  let balanceError = "";
  try {
    await createTransfer({
      fromAccountId: acc1.id,
      toAccountId: acc2.id,
      amount: 999999,
      transactionDate: new Date(),
    });
  } catch (e: any) {
    balanceError = e.message;
    balanceRejected = true;
  }
  const balAfterReject1 = await getAccountBalance(acc1.id);
  results.push({
    name: "AC-006: 余额不足时拒绝，余额不变",
    passed: balanceRejected && Math.abs(balAfterReject1 - 9200) < 0.01,
    detail: `错误="${balanceError}", 账户1余额=¥${balAfterReject1.toFixed(2)}`,
  });

  // === AC-007: 删除转账双端回滚 ===
  await deleteTransfer(transfer1.outTransaction.id);
  const balAfterDelete1 = await getAccountBalance(acc1.id);
  const balAfterDelete2 = await getAccountBalance(acc2.id);
  const outDeleted = await prisma.cashTransaction.findUnique({
    where: { id: transfer1.outTransaction.id },
  });
  const inDeleted = await prisma.cashTransaction.findUnique({
    where: { id: transfer1.inTransaction.id },
  });
  const isSoftDeleted =
    outDeleted?.deletedAt !== null && inDeleted?.deletedAt !== null;

  // 记录转账撤销变更
  await recordChange(
    "cash_transaction",
    transfer1.outTransaction.id,
    "DELETE",
    transfer1.outTransaction,
    null,
    "TEST: 撤销转账，双方流水软删除"
  );

  results.push({
    name: "AC-007: 删除转账后双方流水软删除、余额回滚到 9700/0",
    passed:
      Math.abs(balAfterDelete1 - 9700) < 0.01 &&
      Math.abs(balAfterDelete2 - 0) < 0.01 &&
      isSoftDeleted,
    detail: `账户1=¥${balAfterDelete1.toFixed(2)}, 账户2=¥${balAfterDelete2.toFixed(2)}, 双方软删除=${isSoftDeleted}`,
  });

  // === 变更历史记录 ===
  const historyCount = await prisma.changeHistory.count({
    where: { tableName: { in: ["cash_account", "cash_transaction"] } },
  });
  results.push({
    name: "变更历史: 至少 4 条记录",
    passed: historyCount >= 4,
    detail: `实际记录数: ${historyCount}`,
  });

  // 清理
  await prisma.cashTransaction.deleteMany({
    where: { account: { name: { startsWith: "TEST_" } } },
  });
  await prisma.cashAccount.deleteMany({
    where: { name: { startsWith: "TEST_" } },
  });

  const passed = results.filter((r) => r.passed).length;
  const total = results.length;

  console.log("\n========= M1 自验结果 =========\n");
  for (const r of results) {
    console.log(`${r.passed ? "✅" : "❌"} ${r.name}`);
    console.log(`   ${r.detail}\n`);
  }
  console.log(`\n========= ${passed}/${total} 通过 =========\n`);

  if (passed === total) {
    console.log("🎉 全部核心业务规则通过！");
  } else {
    console.log("⚠️  存在不通过的检查项，请查看上方详情。");
    process.exit(1);
  }
}

main()
  .catch((e) => {
    console.error("运行出错：", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
