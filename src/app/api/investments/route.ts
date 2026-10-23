import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { recordChange } from "@/lib/balance";
import { resolvePrice } from "@/lib/price-resolve";
import { fetchPricesFromSina } from "@/lib/market-sync";
import { z } from "zod";

async function checkAuth() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  return null;
}

const baseSchema = z.object({
  code: z.string().min(1, "标的代码必填"),
  name: z.string().min(1, "名称必填"),
  type: z.enum(["fund", "gold", "bond", "bank理财"], {
    errorMap: () => ({ message: "类型必须是 fund/gold/bond/bank理财" }),
  }),
  assetClass: z.string().min(1, "资产配置大类必填"),
});

// 双模式录入（仿 fundtool HoldingIn）：
// - quantity 模式：直接填份额 + 成本价
// - market 模式：填市值 + 盈亏（率或额），服务端按最新净值反推份额/成本
const investmentSchema = z.discriminatedUnion("mode", [
  baseSchema.extend({
    mode: z.literal("quantity"),
    quantity: z.number().nonnegative("持仓数量必须≥0"),
    costPrice: z.number().positive("成本单价必须>0"),
  }),
  baseSchema.extend({
    mode: z.literal("market"),
    marketValue: z.number().positive("当前市值必须>0"),
    pnlPct: z.number().gt(-100, "盈亏率必须大于 -100%").optional().nullable(),
    pnlAmount: z.number().optional().nullable(),
  }),
]);

export async function GET(req: NextRequest) {
  const authError = await checkAuth();
  if (authError) return authError;

  const items = await prisma.investmentItem.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: "desc" },
  });

  // 计算市值和盈亏（统一取价 + stale 语义）
  const enriched = await Promise.all(
    items.map(async (item) => {
      const latestNv = await prisma.investmentNetValueHistory.findFirst({
        where: { itemId: item.id },
        orderBy: [{ valueDate: "desc" }, { createdAt: "desc" }],
      });
      const latestPrice = await prisma.investmentMarketPrice.findFirst({
        where: { code: item.code },
        orderBy: { priceDate: "desc" },
      });

      const res = resolvePrice({ latestNv, latestPrice });
      const cost = Number(item.costPrice);
      const qty = Number(item.quantity);

      // 有取价基础（净值或行情）即计算市值；完全没有时字段为 null（不再用成本价冒充现价）
      const marketValue = res.price == null ? null : Math.round(qty * res.price * 100) / 100;
      const costTotal = Math.round(qty * cost * 100) / 100;
      const profit = marketValue == null ? null : Math.round((marketValue - costTotal) * 100) / 100;
      const profitRate =
        marketValue == null || costTotal <= 0 ? null : Math.round(((profit as number) / costTotal) * 10000) / 100;

      // stale 细分：
      // - manual（手动净值/黄金/债券/银行理财）：值有效但来源为手动，计入汇总（黄金等本无行情数据，手动值即最新数据点）
      // - none（基金无任何净值/行情）：无现价，排除出汇总
      const staleKind: "manual" | "none" | "fresh" = res.priceSource === "none" ? "none" : res.stale ? "manual" : "fresh";

      return {
        ...item,
        latestNetValue: latestNv?.netValue ?? null,
        latestPriceDate: res.priceDate ?? null,
        source: latestNv ? (latestNv.source === "manual" ? "manual" : "api") : latestPrice ? "api" : null,
        priceSource: res.priceSource,
        stale: staleKind,
        marketValue,
        costTotal,
        profit,
        profitRate,
      };
    })
  );

  // 组合汇总：排除 priceSource=none（无现价）的标的（仿 fundtool portfolio_view 排除无净值行）
  const valid = enriched.filter((i) => i.priceSource !== "none");
  const totalMarketValue = Math.round(valid.reduce((s, i) => s + (i.marketValue as number), 0) * 100) / 100;
  const totalCost = Math.round(valid.reduce((s, i) => s + i.costTotal, 0) * 100) / 100;
  const totalProfit = Math.round((totalMarketValue - totalCost) * 100) / 100;
  const totalProfitRate =
    totalCost > 0 ? Math.round((totalProfit / totalCost) * 10000) / 100 : null;

  return NextResponse.json({
    items: enriched,
    summary: {
      count: enriched.length,
      valuedCount: valid.length,
      totalMarketValue: valid.length > 0 ? totalMarketValue : null,
      totalCost: valid.length > 0 ? totalCost : null,
      totalProfit: valid.length > 0 ? totalProfit : null,
      totalProfitRate,
    },
  });
}

// 取标的最新净值（market 反推模式用）：先本地行情表，后新浪接口
async function resolveLatestNav(code: string): Promise<number | null> {
  const local = await prisma.investmentMarketPrice.findFirst({
    where: { code },
    orderBy: { priceDate: "desc" },
  });
  if (local) return Number(local.price);
  const { prices } = await fetchPricesFromSina([code]);
  const hit = prices.find((p) => p.code === code);
  return hit ? hit.price : null;
}

export async function POST(req: NextRequest) {
  const authError = await checkAuth();
  if (authError) return authError;

  try {
    const raw = await req.json();
    const body = {
      ...raw,
      // quantity 模式数值兼容字符串
      quantity: typeof raw.quantity === "string" ? parseFloat(raw.quantity) : raw.quantity,
      costPrice: typeof raw.costPrice === "string" ? parseFloat(raw.costPrice) : raw.costPrice,
      // market 模式数值兼容字符串
      marketValue: typeof raw.marketValue === "string" ? parseFloat(raw.marketValue) : raw.marketValue,
      pnlPct: typeof raw.pnlPct === "string" ? parseFloat(raw.pnlPct) : raw.pnlPct,
      pnlAmount: typeof raw.pnlAmount === "string" ? parseFloat(raw.pnlAmount) : raw.pnlAmount,
    };

    // 未显式带 mode 时按 quantity 模式处理（向后兼容旧客户端）
    if (body.mode === undefined) body.mode = "quantity";

    const parseResult = investmentSchema.safeParse(body);
    if (!parseResult.success) {
      const errors = parseResult.error.issues.map((i) => i.message);
      return NextResponse.json({ error: errors.join("；") }, { status: 400 });
    }

    const data = parseResult.data;
    const isFund = data.type === "fund";

    // 按模式计算 quantity / costPrice / 初始净值
    // initialNav 为 null 表示无可靠净值点（不写入净值历史，等待同步真实数据）
    let quantity: number;
    let costPrice: number;
    let initialNav: number | null = null;
    let initialNavSource: "manual" | "api" = "manual";
    let modeLabel = "份额+成本";

    if (data.mode === "market") {
      if (data.pnlPct == null && data.pnlAmount == null) {
        return NextResponse.json({ error: "盈亏率或盈亏额至少填一项" }, { status: 400 });
      }
      if (!isFund) {
        return NextResponse.json(
          { error: "仅公募基金支持「市值+盈亏」录入方式（需要实时净值反推），其他类型请用份额+成本" },
          { status: 400 }
        );
      }
      // 盈亏额口径约束：亏损额不能超过市值
      if (data.pnlAmount != null && data.pnlAmount < -data.marketValue) {
        return NextResponse.json({ error: "盈亏额不能小于 -当前市值" }, { status: 400 });
      }
      const nav = await resolveLatestNav(data.code);
      if (nav == null) {
        return NextResponse.json(
          { error: `无法获取标的 ${data.code} 的最新净值，请先在列表页「更新行情」，或改用「份额+成本」录入` },
          { status: 400 }
        );
      }
      // 反推公式（仿 fundtool _derive_shares_cost）：
      // shares = mv / nav；costNav = nav / (1 + pnl%/100) 或 (mv - pnl) / shares
      const shares = Math.round((data.marketValue / nav) * 100) / 100;
      if (shares <= 0) {
        return NextResponse.json({ error: "按最新净值反推的份额为 0，请检查市值输入" }, { status: 400 });
      }
      const costNav =
        data.pnlPct != null
          ? nav / (1 + data.pnlPct / 100)
          : (data.marketValue - (data.pnlAmount as number)) / shares;
      quantity = shares;
      costPrice = Math.round(costNav * 10000) / 10000; // nav 口径 4 位小数
      if (!(costPrice > 0)) {
        return NextResponse.json({ error: "反推的成本价非法，请调整盈亏输入" }, { status: 400 });
      }
      // 初始净值取最新行情（source=api），使盈亏从创建起即真实
      initialNav = nav;
      initialNavSource = "api";
      modeLabel = `市值+盈亏（反推 ${shares.toFixed(2)} 份 × ¥${costPrice.toFixed(4)}）`;
    } else {
      quantity = data.quantity;
      costPrice = data.costPrice;
      // 成本价是买入价，不是净值。初始净值点必须用真实最新净值，
      // 否则会把成本价当净值污染曲线右端。
      // 有真实净值源（基金 / 黄金 ETF，新浪可取）则写入 source=api 点；
      // 无源（债券基金 / 银行理财，新浪取不到）则留空，等「同步历史净值」/「更新行情」补齐。
      const nav = await resolveLatestNav(data.code);
      if (nav != null) {
        initialNav = nav;
        initialNavSource = "api";
      }
    }

    // P1-2 修复：校验 code 是否已存在（含软删除的也不允许重复）
    const existing = await prisma.investmentItem.findFirst({
      where: { code: data.code },
    });
    if (existing) {
      return NextResponse.json(
        { error: `标的代码 ${data.code} 已存在（ID=${existing.id}）` },
        { status: 400 }
      );
    }

    // 自动行情开关：基金 / 黄金 ETF / 债券基金均有真实净值源（新浪 + AKShare 兜底），
    // 纳入自动同步；仅银行理财无外部净值源，保持手动（不参与行情同步）
    const autoSync = data.type !== "bank理财";
    const item = await prisma.investmentItem.create({
      data: {
        code: data.code,
        name: data.name,
        type: data.type,
        assetClass: data.assetClass,
        quantity,
        costPrice,
        manualOverride: !autoSync,
      },
    });

    // 初始净值历史记录（仅有可靠净值点时写入）
    // valueDate 归一化为当天零点，与手动/API 录入的净值日期口径一致；
    // 否则完整时间戳会让该条成为「最新」，压住当天实时行情，导致市值无法更新
    if (initialNav != null) {
      const todayZero = new Date();
      todayZero.setHours(0, 0, 0, 0);
      await prisma.investmentNetValueHistory.create({
        data: {
          itemId: item.id,
          netValue: initialNav,
          valueDate: todayZero,
          source: initialNavSource,
        },
      });
    }

    await recordChange(
      "investment_item",
      item.id,
      "CREATE",
      null,
      item,
      `新增投资标的：${item.name} (${item.code})，${modeLabel}`
    );

    return NextResponse.json({ success: true, item });
  } catch (e: any) {
    return NextResponse.json({ error: "服务器内部错误，请稍后重试" }, { status: 500 });
  }
}
