import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { getAccountsWithBalances } from "@/lib/balance";
import { resolvePrice } from "@/lib/price-resolve";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    // 1. 现金账户余额
    const accounts = await getAccountsWithBalances();
    const totalCash = accounts.reduce((s, a) => s + a.balance, 0);

    // 2. 投资标的市值
    const investmentItems = await prisma.investmentItem.findMany({
      where: { deletedAt: null },
    });
    let totalInvestment = 0;
    const investmentByClass: Record<string, number> = {};
    for (const item of investmentItems) {
      const latestNv = await prisma.investmentNetValueHistory.findFirst({
        where: { itemId: item.id },
        orderBy: [{ valueDate: "desc" }, { createdAt: "desc" }],
      });
      const latestPrice = await prisma.investmentMarketPrice.findFirst({
        where: { code: item.code },
        orderBy: { priceDate: "desc" },
      });
      // stale 语义：无净值/仅手动过期净值的投资不计入总资产（不再用成本价冒充现价）
      const res = resolvePrice({ latestNv, latestPrice });
      if (res.price == null) continue;
      const marketValue = Number(item.quantity) * res.price;
      totalInvestment += marketValue;
      const cls = item.assetClass || "其他";
      investmentByClass[cls] = (investmentByClass[cls] || 0) + marketValue;
    }

    // 3. 实物资产估值
    const physicalAssets = await prisma.physicalAsset.findMany({
      where: { deletedAt: null },
    });
    const totalPhysical = physicalAssets.reduce((s, a) => s + Number(a.valuation), 0);

    // 4. 保险：保额不计入总资产，现金价值计入
    const insurances = await prisma.insurance.findMany({
      where: { deletedAt: null },
    });
    const totalInsuranceCashValue = insurances
      .filter((i) => i.policyType === "savings" || i.policyType === "protection")
      .reduce((s, i) => s + Number(i.cashValue), 0);
    const totalInsuranceCoverage = insurances.reduce((s, i) => s + Number(i.coverage), 0);

    // 5. 负债
    const liabilities = await prisma.liability.findMany({
      where: { deletedAt: null },
    });
    const totalLiability = liabilities.reduce((s, l) => s + Number(l.principal), 0);

    // 核心指标
    const totalAssets = totalCash + totalInvestment + totalPhysical + totalInsuranceCashValue;
    const netWorth = totalAssets - totalLiability;
    const investableAssets = totalCash + totalInvestment; // 可投资金融资产 = 现金 + 投资
    let liabilityRatio: number;
    if (netWorth > 0) {
      liabilityRatio = (totalLiability / netWorth) * 100;
    } else if (netWorth === 0) {
      liabilityRatio = 100;
    } else {
      liabilityRatio = -1; // 资不抵债标记
    }

    // 资产结构饼图数据
    const assetStructure = [
      { name: "现金", value: totalCash, color: "#1E3A5F" },
      { name: "投资", value: totalInvestment, color: "#2D5A8A" },
      { name: "实物", value: totalPhysical, color: "#0D8B9A" },
      { name: "保险现金价值", value: totalInsuranceCashValue, color: "#6B5B95" },
    ].filter((a) => a.value > 0);

    // 可投资资产内部结构（现金与资产大类使用不同色板，避免撞色）
    const investableStructure = [
      { name: "现金", value: totalCash, color: "#1E3A5F" },
      ...Object.entries(investmentByClass).map(([name, value], idx) => ({
        name,
        value,
        color: ["#0D8B9A", "#6B5B95", "#D4752A", "#1A8A5C"][idx % 4],
      })),
    ].filter((a) => a.value > 0);

    // 6. 再平衡偏离度计算
    const targetConfigs = await prisma.assetTargetConfig.findMany();
    const deviations: Array<{
      assetClass: string;
      actualPercent: number;
      targetPercent: number;
      deviation: number;
      exceedsThreshold: boolean;
    }> = [];

    if (investableAssets > 0 && targetConfigs.length > 0) {
      for (const cfg of targetConfigs) {
        const target = Number(cfg.targetPercent);
        // 实际占比：现金按现金账户，投资按 assetClass 聚合
        let actual = 0;
        if (cfg.assetClass === "现金") {
          actual = (totalCash / investableAssets) * 100;
        } else {
          actual = ((investmentByClass[cfg.assetClass] || 0) / investableAssets) * 100;
        }
        const deviation = Math.abs(actual - target);
        deviations.push({
          assetClass: cfg.assetClass,
          actualPercent: parseFloat(actual.toFixed(2)),
          targetPercent: target,
          deviation: parseFloat(deviation.toFixed(2)),
          exceedsThreshold: deviation > 5, // 默认阈值 ±5%
        });
      }
    }

    // 7. 提醒
    const now = new Date();
    const threeDaysLater = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

    // 缴费提醒（保险）
    const premiumReminders = insurances
      .filter((i) => i.nextDueDate && i.nextDueDate <= threeDaysLater && i.nextDueDate >= now)
      .map((i) => ({
        type: "premium" as const,
        title: `保单缴费提醒：${i.name}`,
        detail: `保费 ¥${Number(i.premium).toFixed(2)}，缴费日 ${i.nextDueDate!.toISOString().slice(0, 10)}`,
      }));

    // 月供提醒（负债）
    const paymentReminders = liabilities
      .filter((l) => l.nextDueDate && l.nextDueDate <= threeDaysLater && l.nextDueDate >= now)
      .map((l) => ({
        type: "payment" as const,
        title: `月供提醒：${l.name}`,
        detail: `月供 ¥${Number(l.monthlyPayment).toFixed(2)}，还款日 ${l.nextDueDate!.toISOString().slice(0, 10)}`,
      }));

    // 偏离提醒
    const deviationReminders = deviations
      .filter((d) => d.exceedsThreshold)
      .map((d) => ({
        type: "deviation" as const,
        title: `仓位偏离：${d.assetClass}`,
        detail: `实际 ${d.actualPercent.toFixed(1)}% / 目标 ${d.targetPercent.toFixed(1)}% / 偏离 ${d.deviation.toFixed(1)}%`,
      }));

    return NextResponse.json({
      metrics: {
        totalAssets: parseFloat(totalAssets.toFixed(2)),
        netWorth: parseFloat(netWorth.toFixed(2)),
        investableAssets: parseFloat(investableAssets.toFixed(2)),
        totalLiability: parseFloat(totalLiability.toFixed(2)),
        totalCash: parseFloat(totalCash.toFixed(2)),
        totalInvestment: parseFloat(totalInvestment.toFixed(2)),
        totalPhysical: parseFloat(totalPhysical.toFixed(2)),
        totalInsuranceCashValue: parseFloat(totalInsuranceCashValue.toFixed(2)),
        totalInsuranceCoverage: parseFloat(totalInsuranceCoverage.toFixed(2)),
        liabilityRatio: parseFloat(liabilityRatio.toFixed(2)),
      },
      assetStructure,
      investableStructure,
      deviations,
      reminders: [...deviationReminders, ...premiumReminders, ...paymentReminders],
    });
  } catch (e: any) {
    return NextResponse.json({ error: "服务器内部错误，请稍后重试" }, { status: 500 });
  }
}
