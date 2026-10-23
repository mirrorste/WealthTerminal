import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import ExcelJS from "exceljs";

const DISCLAIMER = "本工具仅为资产台账记录，不构成投资建议，市场有风险，投资需谨慎。";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    const workbook = new ExcelJS.Workbook();
    const exportTime = new Date().toLocaleString("zh-CN");

    // 1. 现金账户
    const accounts = await prisma.cashAccount.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
    });
    const wsAccounts = workbook.addWorksheet("现金账户");
    wsAccounts.headerFooter = { oddHeader: `&L${DISCLAIMER}&R导出时间：${exportTime}` };
    wsAccounts.addRow(["账户名称", "账户类型", "币种", "初始余额", "创建时间"]);
    accounts.forEach((a) => {
      wsAccounts.addRow([a.name, a.accountType, a.currency, Number(a.initialBalance), a.createdAt]);
    });

    // 2. 收支流水
    const transactions = await prisma.cashTransaction.findMany({
      where: { deletedAt: null },
      orderBy: { transactionDate: "desc" },
      include: { account: { select: { name: true } } },
    });
    const wsTx = workbook.addWorksheet("收支流水");
    wsTx.headerFooter = { oddHeader: `&L${DISCLAIMER}&R导出时间：${exportTime}` };
    wsTx.addRow(["账户", "类型", "金额", "分类", "标签", "日期", "备注"]);
    transactions.forEach((t) => {
      wsTx.addRow([
        t.account?.name || "",
        t.type,
        Number(t.amount),
        t.category || "",
        t.tags || "",
        t.transactionDate,
        t.description || "",
      ]);
    });

    // 3. 投资标的与净值
    const investments = await prisma.investmentItem.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
    });
    const wsInv = workbook.addWorksheet("投资标的");
    wsInv.headerFooter = { oddHeader: `&L${DISCLAIMER}&R导出时间：${exportTime}` };
    wsInv.addRow(["代码", "名称", "类型", "资产配置大类", "数量", "成本单价", "净值来源", "创建时间"]);
    investments.forEach((i) => {
      wsInv.addRow([i.code, i.name, i.type, i.assetClass || "", Number(i.quantity), Number(i.costPrice), i.manualOverride ? "手动" : "自动", i.createdAt]);
    });

    // 4. 净值历史
    const nvHistory = await prisma.investmentNetValueHistory.findMany({
      orderBy: { valueDate: "desc" },
      include: { item: { select: { code: true, name: true } } },
    });
    const wsNv = workbook.addWorksheet("净值历史");
    wsNv.headerFooter = { oddHeader: `&L${DISCLAIMER}&R导出时间：${exportTime}` };
    wsNv.addRow(["标的代码", "标的名称", "净值", "日期", "来源"]);
    nvHistory.forEach((n) => {
      wsNv.addRow([n.item?.code || "", n.item?.name || "", Number(n.netValue), n.valueDate, n.source]);
    });

    // 5. 实物资产
    const physical = await prisma.physicalAsset.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
    });
    const wsPhy = workbook.addWorksheet("实物资产");
    wsPhy.headerFooter = { oddHeader: `&L${DISCLAIMER}&R导出时间：${exportTime}` };
    wsPhy.addRow(["名称", "类型", "购买成本", "当前估值", "描述", "创建时间"]);
    physical.forEach((p) => {
      wsPhy.addRow([p.name, p.assetType, Number(p.purchaseCost), Number(p.valuation), p.description || "", p.createdAt]);
    });

    // 6. 保单
    const insurances = await prisma.insurance.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
    });
    const wsIns = workbook.addWorksheet("保单");
    wsIns.headerFooter = { oddHeader: `&L${DISCLAIMER}&R导出时间：${exportTime}` };
    wsIns.addRow(["名称", "类型", "保额", "现金价值", "保费", "下次缴费日", "保单号", "创建时间"]);
    insurances.forEach((i) => {
      wsIns.addRow([i.name, i.policyType, Number(i.coverage), Number(i.cashValue), Number(i.premium), i.nextDueDate || "", i.policyNo || "", i.createdAt]);
    });

    // 7. 负债
    const liabilities = await prisma.liability.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
    });
    const wsLia = workbook.addWorksheet("负债");
    wsLia.headerFooter = { oddHeader: `&L${DISCLAIMER}&R导出时间：${exportTime}` };
    wsLia.addRow(["名称", "类型", "本金", "月供", "利率", "下次还款日", "创建时间"]);
    liabilities.forEach((l) => {
      wsLia.addRow([l.name, l.liabilityType, Number(l.principal), Number(l.monthlyPayment), l.interestRate ? Number(l.interestRate) : "", l.nextDueDate || "", l.createdAt]);
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const filename = `wealth-terminal-export-${new Date().toISOString().slice(0, 10)}.xlsx`;

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (e: any) {
    console.error("Excel export error:", e);
    return NextResponse.json({ error: "服务器内部错误，请稍后重试" }, { status: 500 });
  }
}
