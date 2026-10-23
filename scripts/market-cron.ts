/**
 * 自动行情定时任务（AKShare）
 * 运行方式：npx tsx scripts/market-cron.ts
 *
 * 调度规则：
 * - 工作日（周一至周五）15:30 执行
 * - 通过 AKShare 交易日历判定当天是否真实开市
 * - 手动估值优先（manualOverride=true 的标的跳过）
 */

import cron from "node-cron";
import { spawn } from "child_process";
import { syncMarketPrices } from "../src/lib/market-sync";

function log(msg: string) {
  console.log(`[${new Date().toISOString()}] ${msg}`);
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
        log("交易日历解析失败，默认按交易日处理");
        resolve(true);
      }
    });
    py.on("error", () => {
      log("交易日历进程启动失败，默认按交易日处理");
      resolve(true);
    });
  });
}

async function runSync() {
  log("===== 行情同步任务开始 =====");

  const trading = await isTradingDay();
  if (!trading) {
    log("今日非交易日，跳过行情同步");
    return;
  }

  log("今日为交易日，开始拉取行情...");

  try {
    const result = await syncMarketPrices();
    log(`行情同步完成：更新 ${result.updated}/${result.total} 条`);
    if (result.errors && result.errors.length > 0) {
      log(`错误/降级提示 (${result.errors.length} 条)：${result.errors.join("; ")}`);
    }
    if (result.alerts && result.alerts.length > 0) {
      log(`⚠️ 异常波动告警：${result.alerts.join("; ")}`);
    }
  } catch (e: any) {
    log(`行情同步异常：${e.message}`);
  }

  log("===== 行情同步任务结束 =====");
}

// 周一至周五 15:30 执行（AKShare 收盘后）
const job = cron.schedule("30 15 * * 1-5", async () => {
  await runSync();
}, { scheduled: true, timezone: "Asia/Shanghai" });

log("行情定时任务已启动（调度：工作日 15:30）");

// 如果直接运行本脚本，保持进程不退出
if (require.main === module) {
  // 首次立即执行一次（便于测试）
  runSync().catch((e) => log(`首次同步异常：${e.message}`));
}

export { runSync };
