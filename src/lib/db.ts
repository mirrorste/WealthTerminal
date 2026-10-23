import { PrismaClient } from "@prisma/client";
import { existsSync } from "fs";
import { isAbsolute, join, resolve } from "path";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

/**
 * 解析 SQLite 数据库实际文件路径。
 * Prisma 的相对 DATABASE_URL（如 file:./prisma/dev.db）是相对 schema 所在目录（prisma/）解析的，
 * 因此实际库文件为 <项目根>/prisma/<相对路径>；绝对路径（Docker 部署 file:/app/prisma/dev.db）直接使用。
 */
export function resolveDbPath(): string {
  const raw = process.env.DATABASE_URL?.replace(/^file:/, "") || "./prisma/dev.db";
  if (isAbsolute(raw)) return raw;
  const candidate = resolve(process.cwd(), "prisma", raw);
  if (existsSync(candidate)) return candidate;
  // 兜底：相对项目根（覆盖非常规部署布局）
  return join(process.cwd(), raw);
}

// 启用 SQLite WAL 模式（提升并发性能）
// 注意：journal_mode 返回结果集，须用 $queryRawUnsafe（$executeRawUnsafe 会报 P2010，
// 之前的 .catch 静默吞掉了该错误，WAL 实际可能从未启用）
prisma.$queryRawUnsafe("PRAGMA journal_mode=WAL;").catch(() => {
  // 忽略不支持 WAL 的场景
});
