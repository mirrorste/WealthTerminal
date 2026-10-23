import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma, resolveDbPath } from "@/lib/db";
import { readFileSync, existsSync, readdirSync, statSync, unlinkSync, mkdirSync } from "fs";
import { join, basename } from "path";

const BACKUP_DIR = process.env.BACKUP_DIR || "./backups";
const KEEP_DAYS = 30;

function ensureBackupDir() {
  try {
    mkdirSync(BACKUP_DIR, { recursive: true });
  } catch {
    // ignore
  }
}

function listBackups() {
  ensureBackupDir();
  if (!existsSync(BACKUP_DIR)) return [];
  const files = readdirSync(BACKUP_DIR)
    .filter((f) => f.startsWith("wealth_") && f.endsWith(".db"))
    .map((f) => {
      const stat = statSync(join(BACKUP_DIR, f));
      return { name: f, size: stat.size, createdAt: stat.mtime };
    })
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return files;
}

function cleanupOldBackups() {
  ensureBackupDir();
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - KEEP_DAYS);
  const files = readdirSync(BACKUP_DIR).filter((f) => f.startsWith("wealth_") && f.endsWith(".db"));
  for (const f of files) {
    const stat = statSync(join(BACKUP_DIR, f));
    if (stat.mtime < cutoff) {
      try {
        unlinkSync(join(BACKUP_DIR, f));
      } catch {
        // ignore
      }
    }
  }
}

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const url = new URL(req.url);
  const downloadName = url.searchParams.get("name");

  // 下载指定备份文件
  if (downloadName) {
    try {
      const safeName = basename(downloadName);
      if (!safeName.startsWith("wealth_") || !safeName.endsWith(".db")) {
        return NextResponse.json({ error: "非法文件名" }, { status: 400 });
      }
      const filePath = join(BACKUP_DIR, safeName);
      if (!existsSync(filePath)) {
        return NextResponse.json({ error: "文件不存在" }, { status: 404 });
      }
      const data = readFileSync(filePath);
      return new NextResponse(data, {
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Disposition": `attachment; filename="${safeName}"`,
        },
      });
    } catch (e: any) {
      console.error("Backup download error:", e);
      return NextResponse.json({ error: "服务器内部错误，请稍后重试" }, { status: 500 });
    }
  }

  // 返回备份列表
  try {
    const backups = listBackups();
    const dbPath = resolveDbPath();
    const dbExists = existsSync(dbPath);
    const dbSize = dbExists ? statSync(dbPath).size : 0;

    return NextResponse.json({
      dbPath,
      dbSize,
      backupDir: BACKUP_DIR,
      keepDays: KEEP_DAYS,
      backups,
    });
  } catch (e: any) {
    console.error("Backup list error:", e);
    return NextResponse.json({ error: "服务器内部错误，请稍后重试" }, { status: 500 });
  }
}

export async function POST() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    ensureBackupDir();
    cleanupOldBackups();

    const dbPath = resolveDbPath();
    if (!existsSync(dbPath)) {
      return NextResponse.json({ error: "数据库文件不存在" }, { status: 404 });
    }

    // WAL checkpoint：确保 -wal 中未落盘写入进入主库文件，再复制
    // 注意：checkpoint 返回结果集，须用 $queryRawUnsafe（$executeRawUnsafe 会报 P2010）
    await prisma.$queryRawUnsafe("PRAGMA wal_checkpoint(TRUNCATE);");

    const timestamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
    const backupName = `wealth_${timestamp}.db`;
    const backupPath = join(BACKUP_DIR, backupName);

    const data = readFileSync(dbPath);
    const { writeFileSync } = await import("fs");
    writeFileSync(backupPath, data);

    return NextResponse.json({
      success: true,
      backupName,
      backupPath,
      size: data.length,
    });
  } catch (e: any) {
    console.error("Backup create error:", e);
    return NextResponse.json({ error: "服务器内部错误，请稍后重试" }, { status: 500 });
  }
}
