import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const url = new URL(req.url);
  const moduleFilter = url.searchParams.get("module");
  const startDate = url.searchParams.get("start");
  const endDate = url.searchParams.get("end");
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1"));
  const pageSize = Math.min(100, Math.max(1, parseInt(url.searchParams.get("pageSize") || "20")));

  const where: any = {};
  if (moduleFilter) where.tableName = moduleFilter;
  if (startDate || endDate) {
    where.changedAt = {};
    if (startDate) where.changedAt.gte = new Date(startDate + "T00:00:00.000+08:00");
    if (endDate) where.changedAt.lte = new Date(endDate + "T23:59:59.999+08:00");
  }

  const [items, total] = await Promise.all([
    prisma.changeHistory.findMany({
      where,
      orderBy: { changedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.changeHistory.count({ where }),
  ]);

  return NextResponse.json({ items, total, page, pageSize });
}
