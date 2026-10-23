import cron from "node-cron";
import { spawn } from "child_process";
import { syncMarketPrices } from "./market-sync";
import { prisma, resolveDbPath } from "./db";
import { readFileSync, existsSync, readdirSync, statSync, unlinkSync, mkdirSync } from "fs";
import { join } from "path";

let cronInitialized = false;

function log(msg: string) {
  console.log(`[market-cron] ${msg}`);
}

async function isTradingDay(): Promise<boolean> {
  return new Promise((resolve) => {
    const scriptPath = process.cwd() + "/scripts/akshare_calendar.py";
    const py = spawn("python3", [scriptPath], { timeout: 30000 });
    let stdout = "";
    py.stdout.on("data", (d) => {
      stdout += d.toString();
    });
    py.on("close", () => {
      try {
        const result = JSON.parse(stdout);
        resolve(result.is_trading_day === true);
      } catch {
        resolve(false);
      }
    });
    py.on("error", () => resolve(false));
  });
}

async function runSync() {
  const trading = await isTradingDay();
  if (!trading) {
    log("今日非交易日或日历判定失败，跳过行情同步");
    return;
  }
  try {
    const result = await syncMarketPrices();
    log(`同步完成：${result.updated}/${result.total} 条更新`);
    if (result.alerts?.length) {
      log(`告警：${result.alerts.join("; ")}`);
    }
  } catch (e: any) {
    log(`同步异常：${e.message}`);
  }
}

const BACKUP_DIR = process.env.BACKUP_DIR || "./backups";
const KEEP_DAYS = 30;

function ensureBackupDir() {
  try {
    mkdirSync(BACKUP_DIR, { recursive: true });
  } catch {
    // ignore
  }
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
        log(`清理过期备份：${f}`);
      } catch {
        // ignore
      }
    }
  }
}

async function runBackup() {
  try {
    ensureBackupDir();
    cleanupOldBackups();

    const dbPath = resolveDbPath();
    if (!existsSync(dbPath)) {
      log("备份跳过：数据库文件不存在");
      return;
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

    log(`备份完成：${backupName}（${data.length} bytes）`);
  } catch (e: any) {
    log(`备份异常：${e.message}`);
  }
}

export function initMarketCron() {
  if (cronInitialized) return;
  if (process.env.DISABLE_MARKET_CRON === "true") return;

  cronInitialized = true;

  // 工作日 15:30 执行行情同步
  cron.schedule("30 15 * * 1-5", async () => {
    await runSync();
  }, { scheduled: true, timezone: "Asia/Shanghai" });

  // 每日 02:00 执行数据备份
  cron.schedule("0 2 * * *", async () => {
    await runBackup();
  }, { scheduled: true, timezone: "Asia/Shanghai" });

  log("行情定时任务已注册（工作日 15:30）");
  log("备份定时任务已注册（每日 02:00，保留 30 天）");
}
