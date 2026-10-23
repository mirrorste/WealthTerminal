import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { recordChange } from "@/lib/balance";
import { z } from "zod";

async function checkAuth() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  return null;
}

const netValueSchema = z.object({
  netValue: z.number().positive("净值必须大于0"),
  valueDate: z.string().min(1, "日期必填"),
});

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const authError = await checkAuth();
  if (authError) return authError;

  const id = parseInt(params.id);
  const item = await prisma.investmentItem.findUnique({ where: { id } });
  if (!item || item.deletedAt) {
    return NextResponse.json({ error: "投资标的不存在" }, { status: 404 });
  }

  const history = await prisma.investmentNetValueHistory.findMany({
    where: { itemId: id },
    orderBy: { valueDate: "desc" },
    take: 100,
  });

  return NextResponse.json({ history });
}

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const authError = await checkAuth();
  if (authError) return authError;

  try {
    const id = parseInt(params.id);
    const raw = await req.json();
    const body = {
      ...raw,
      netValue: typeof raw.netValue === "string" ? parseFloat(raw.netValue) : raw.netValue,
    };

    const parseResult = netValueSchema.safeParse(body);
    if (!parseResult.success) {
      const errors = parseResult.error.issues.map((i) => i.message);
      return NextResponse.json({ error: errors.join("；") }, { status: 400 });
    }

    const { netValue, valueDate } = parseResult.data;

    // 校验标的存在（且未归档），孤儿 id 返回 404 而非 500
    const item = await prisma.investmentItem.findUnique({ where: { id } });
    if (!item || item.deletedAt) {
      return NextResponse.json({ error: "投资标的不存在" }, { status: 404 });
    }

    const dateObj = new Date(valueDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const inputDate = new Date(dateObj);
    inputDate.setHours(0, 0, 0, 0);

    // 检查是否已有同日期记录
    const existing = await prisma.investmentNetValueHistory.findFirst({
      where: {
        itemId: id,
        valueDate: {
          gte: new Date(inputDate.getFullYear(), inputDate.getMonth(), inputDate.getDate()),
          lt: new Date(inputDate.getFullYear(), inputDate.getMonth(), inputDate.getDate() + 1),
        },
      },
    });

    if (existing && inputDate.getTime() < today.getTime()) {
      return NextResponse.json(
        { error: "历史日期的净值记录已锁定，不可修改" },
        { status: 400 }
      );
    }

    let record;
    if (existing) {
      // 当日记录可更新
      record = await prisma.investmentNetValueHistory.update({
        where: { id: existing.id },
        data: {
          netValue,
          source: "manual",
        },
      });
    } else {
      record = await prisma.investmentNetValueHistory.create({
        data: {
          itemId: id,
          netValue,
          valueDate: dateObj,
          source: "manual",
        },
      });
    }

    // 标记标的为手动覆盖（item 已存在，update 必然命中 1 行）
    await prisma.investmentItem.update({
      where: { id },
      data: { manualOverride: true },
    });

    await recordChange(
      "investment_net_value_history",
      record.id,
      existing ? "UPDATE" : "CREATE",
      existing || null,
      record,
      `${existing ? "更新" : "新增"}净值：¥${netValue.toFixed(4)} (${valueDate})`
    );

    return NextResponse.json({ success: true, record });
  } catch (e: any) {
    return NextResponse.json({ error: "服务器内部错误，请稍后重试" }, { status: 500 });
  }
}
