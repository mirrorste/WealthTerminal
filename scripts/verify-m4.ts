/**
 * M4 自验脚本：验证 WP-18~23 + M3 质检 P2 四项修复 + M1/M2/M3 核心回归
 *
 * 运行前置：
 *   1. npx prisma db push --accept-data-loss
 *   2. npm run build && npm start -p 3100
 *   3. npx tsx scripts/verify-m4.ts
 */

import { PrismaClient, Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import fs from "fs";
import path from "path";
import { api, login, waitForServer, getBaseUrl, getSessionCookie } from "./lib/api-client";
import ExcelJS from "exceljs";

const prisma = new PrismaClient();

interface CheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

const results: CheckResult[] = [];

function check(name: string, passed: boolean, detail: string) {
  results.push({ name, passed, detail });
}

function near(actual: number, expected: number, tol = 0.01): boolean {
  return Math.abs(actual - expected) < tol;
}

const ROOT = path.join(__dirname, "..");
function readSource(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), "utf-8");
}

async function resetAll() {
  await prisma.changeHistory.deleteMany({});
  await prisma.assetTargetConfig.deleteMany({});
  await prisma.physicalAsset.deleteMany({});
  await prisma.insurance.deleteMany({});
  await prisma.liability.deleteMany({});
  await prisma.investmentNetValueHistory.deleteMany({});
  await prisma.investmentMarketPrice.deleteMany({});
  await prisma.investmentItem.deleteMany({});
  await prisma.cashTransaction.deleteMany({});
  await prisma.cashAccount.deleteMany({});
}

async function main() {
  // ---------- 前置 ----------
  const serverReady = await waitForServer(30000);
  if (!serverReady) {
    console.error(`❌ 应用服务未就绪（${getBaseUrl()}）。请先 npm run build && npm start -p 3100`);
    process.exit(1);
  }

  const existingUser = await prisma.user.findFirst();
  if (!existingUser) {
    await prisma.user.create({
      data: { password: await bcrypt.hash("test123", 12) },
    });
  } else {
    await prisma.user.update({
      where: { id: existingUser.id },
      data: { password: await bcrypt.hash("test123", 12) },
    });
  }
  if (!(await login("test123"))) {
    console.error("❌ 登录失败（默认密码 test123）");
    process.exit(1);
  }
  console.log(`✓ 已连接 ${getBaseUrl()} 并登录\n`);

  await resetAll();

  // ============================================================
  // WP-18: 手机端页面适配（源码级断言）
  // ============================================================

  const bottomNavSrc = readSource("src/components/BottomNav.tsx");
  check(
    "WP-18: 底部 Tab 导航为 4 栏（首页/账户/投资/更多）",
    bottomNavSrc.includes("grid-cols-4") &&
      bottomNavSrc.includes("/dashboard") &&
      bottomNavSrc.includes("/accounts") &&
      bottomNavSrc.includes("/investments") &&
      bottomNavSrc.includes("/more"),
    `含 grid-cols-4=${bottomNavSrc.includes("grid-cols-4")}, 首页/账户/投资/更多均存在`
  );

  check(
    "WP-18: 底部导航在手机端显示（md:hidden）且触控区 ≥44px",
    bottomNavSrc.includes("md:hidden") && bottomNavSrc.includes("min-h-[44px]"),
    `含 md:hidden=${bottomNavSrc.includes("md:hidden")}, 含 min-h-[44px]=${bottomNavSrc.includes("min-h-[44px]")}`
  );

  const dashClientSrc = readSource("src/app/dashboard/DashboardClient.tsx");
  check(
    "WP-18: Dashboard 同步使用 4-tab 底部导航",
    dashClientSrc.includes("grid-cols-4") && dashClientSrc.includes("/more"),
    `Dashboard 含 grid-cols-4=${dashClientSrc.includes("grid-cols-4")}, 含 /more=${dashClientSrc.includes("/more")}`
  );

  // ============================================================
  // WP-19: Excel 数据导出
  // ============================================================

  // 先创建一些数据用于导出验证
  const accExcel = await api("POST", "/api/accounts", {
    name: "TEST_导出账户", accountType: "savings", initialBalance: 10000,
  });
  await api("POST", "/api/transactions", {
    accountId: accExcel.body?.account?.id,
    amount: 5000, type: "income", category: "工资",
    transactionDate: new Date().toISOString(),
  });
  await api("POST", "/api/physical-assets", {
    name: "TEST_导出车辆", assetType: "车辆", purchaseCost: 200000, valuation: 180000,
  });

  const excelApi = await api("GET", "/api/export/excel");
  check(
    "WP-19: Excel 导出 API 返回 200",
    excelApi.status === 200,
    `status=${excelApi.status}`
  );

  // 用带 session cookie 的 fetch 获取 Content-Type 与二进制内容
  const excelFetch = await fetch(`${getBaseUrl()}/api/export/excel`, {
    headers: { Cookie: getSessionCookie() },
  });
  const ct = excelFetch.headers.get("content-type") || "";
  check(
    "WP-19: Excel 导出响应 Content-Type 为 application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ct.includes("spreadsheetml.sheet"),
    `Content-Type=${ct}`
  );

  const excelBuf = await excelFetch.arrayBuffer();
  check(
    "WP-19: Excel 导出文件大小 > 0",
    excelBuf.byteLength > 0,
    `size=${excelBuf.byteLength} bytes`
  );

  // P2-6: Excel 工作表数量与数值抽样核对
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(excelBuf) as any);
  const sheetNames = workbook.worksheets.map((ws) => ws.name);
  const expectedSheets = ["现金账户", "收支流水", "投资标的", "净值历史", "实物资产", "保单", "负债"];
  check(
    "P2-6: Excel 导出含 7 个工作表",
    sheetNames.length === 7 && expectedSheets.every((s) => sheetNames.includes(s)),
    `sheets=[${sheetNames.join(", ")}]`
  );

  // 抽样核对：现金账户工作表第一行数据应与创建时一致
  const wsAccounts = workbook.getWorksheet("现金账户");
  const accRows = wsAccounts!.getRows(2, wsAccounts!.rowCount) || [];
  const accDataRow = accRows.find((r) => r.getCell(1).value === "TEST_导出账户");
  check(
    "P2-6: Excel 现金账户抽样数值与页面口径一致",
    accDataRow !== undefined && Number(accDataRow.getCell(4).value) === 10000,
    `TEST_导出账户 初始余额=${accDataRow?.getCell(4).value}（期望10000）`
  );

  // 抽样核对：实物资产工作表
  const wsPhy = workbook.getWorksheet("实物资产");
  const phyRows = wsPhy!.getRows(2, wsPhy!.rowCount) || [];
  const phyDataRow = phyRows.find((r) => r.getCell(1).value === "TEST_导出车辆");
  check(
    "P2-6: Excel 实物资产抽样数值与页面口径一致",
    phyDataRow !== undefined && Number(phyDataRow.getCell(3).value) === 200000,
    `TEST_导出车辆 购买成本=${phyDataRow?.getCell(3).value}（期望200000）`
  );

  // 检查导出页源码含免责声明
  const exportPageSrc = readSource("src/app/export/page.tsx");
  check(
    "WP-19: 导出页面含免责声明",
    exportPageSrc.includes("不构成投资建议") || exportPageSrc.includes("免责声明"),
    `导出页含风险提示=${exportPageSrc.includes("不构成投资建议")}`
  );

  // ============================================================
  // WP-20: 变更历史查询（筛选 + 分页 + 只读）
  // ============================================================

  // 等待 change_history 有数据
  const histAll = await api("GET", "/api/history?page=1&pageSize=5");
  check(
    "WP-20: 变更历史 API 支持分页（page + pageSize）",
    histAll.ok && Array.isArray(histAll.body?.items) && histAll.body?.total !== undefined,
    `status=${histAll.status}, items.length=${histAll.body?.items?.length}, total=${histAll.body?.total}`
  );

  const histFilter = await api("GET", "/api/history?module=physical_asset&page=1&pageSize=10");
  const allPhysical = histFilter.body?.items?.filter((h: any) => h.tableName === "physical_asset") || [];
  check(
    "WP-20: 变更历史支持按模块（tableName）筛选",
    histFilter.ok && allPhysical.length === (histFilter.body?.items?.length || 0),
    `筛选 physical_asset 后全部命中=${allPhysical.length === (histFilter.body?.items?.length || 0)}`
  );

  // 只读：确认没有 DELETE /api/history 端点
  const hasDeleteHistory = fs.existsSync(path.join(ROOT, "src/app/api/history/[id]"));
  check(
    "WP-20: 变更历史只读不可删改（无 DELETE 端点）",
    !hasDeleteHistory,
    `存在 DELETE 端点目录=${hasDeleteHistory}`
  );

  // ============================================================
  // WP-21: 数据备份
  // ============================================================

  const backupPost = await api("POST", "/api/backup");
  check(
    "WP-21: 手动备份 API 成功创建备份文件",
    backupPost.ok && backupPost.body?.success === true && backupPost.body?.backupName,
    `status=${backupPost.status}, success=${backupPost.body?.success}, name=${backupPost.body?.backupName}`
  );

  const backupGet = await api("GET", "/api/backup");
  const hasBackup = (backupGet.body?.backups || []).some(
    (b: any) => b.name === backupPost.body?.backupName
  );
  check(
    "WP-21: 备份列表 API 返回新建备份",
    backupGet.ok && hasBackup,
    `status=${backupGet.status}, 包含新备份=${hasBackup}, 总数=${backupGet.body?.backups?.length}`
  );

  // 自动备份策略源码检查
  const cronInitSrc = readSource("src/lib/market-cron-init.ts");
  check(
    "WP-21: 自动备份定时任务已注册（每日 02:00）",
    cronInitSrc.includes("0 2 * * *") && cronInitSrc.includes("runBackup"),
    `含 0 2 * * *=${cronInitSrc.includes("0 2 * * *")}, 含 runBackup=${cronInitSrc.includes("runBackup")}`
  );

  check(
    "WP-21: 备份保留 30 天策略",
    cronInitSrc.includes("KEEP_DAYS = 30") || cronInitSrc.includes("KEEP_DAYS=30"),
    `源码含 KEEP_DAYS=30=${cronInitSrc.includes("KEEP_DAYS = 30") || cronInitSrc.includes("KEEP_DAYS=30")}`
  );

  // ============================================================
  // WP-22: 系统设置与帮助
  // ============================================================

  // 密码修改：先改密码，再用新密码登录
  const changePw = await api("POST", "/api/auth", {
    action: "change_password",
    password: "test123",
    newPassword: "newpass456",
  });
  check(
    "WP-22: 密码修改成功（验证原密码）",
    changePw.ok,
    `status=${changePw.status}`
  );

  // 用旧密码登录应失败
  const oldLogin = await api("POST", "/api/auth", {
    action: "login", password: "test123",
  });
  check(
    "WP-22: 旧密码登录失败",
    oldLogin.status === 401,
    `status=${oldLogin.status}`
  );

  // 用新密码登录应成功
  const newLogin = await api("POST", "/api/auth", {
    action: "login", password: "newpass456",
  });
  check(
    "WP-22: 新密码登录成功",
    newLogin.ok,
    `status=${newLogin.status}`
  );

  // 恢复默认密码以便后续用例
  await api("POST", "/api/auth", {
    action: "change_password",
    password: "newpass456",
    newPassword: "test123",
  });
  await login("test123");

  // 设置页源码检查
  const settingsSrc = readSource("src/app/settings/SettingsClient.tsx");
  check(
    "WP-22: 设置页含系统信息（版本、技术栈）",
    settingsSrc.includes("系统信息") && settingsSrc.includes("版本"),
    `含系统信息=${settingsSrc.includes("系统信息")}, 含版本=${settingsSrc.includes("版本")}`
  );

  check(
    "WP-22: 设置页常驻免责声明",
    settingsSrc.includes("免责声明") || settingsSrc.includes("不构成投资建议"),
    `含免责声明=${settingsSrc.includes("免责声明") || settingsSrc.includes("不构成投资建议")}`
  );

  // 帮助页
  const helpSrc = readSource("src/app/help/page.tsx");
  check(
    "WP-22: 帮助页含手机 4 步记账路径",
    helpSrc.includes("快速记账") && helpSrc.includes("记一笔"),
    `含快速记账=${helpSrc.includes("快速记账")}, 含记一笔=${helpSrc.includes("记一笔")}`
  );

  // ============================================================
  // WP-23: 端到端集成测试
  // ============================================================

  // 负债率边界：净资产 = 0 时负债率应为 100；净资产 < 0 时应为 -1
  // 构造数据集：总资产 = 负债 = 100000 → 净资产 = 0
  await resetAll();
  await api("POST", "/api/accounts", { name: "TEST_零资产", accountType: "savings", initialBalance: 0 });
  await api("POST", "/api/liabilities", { name: "TEST_等额负债", liabilityType: "消费贷", principal: 100000, monthlyPayment: 1000, interestRate: 5 });
  const dashZero = await api("GET", "/api/dashboard");
  const lrZero = dashZero.body?.metrics?.liabilityRatio;
  check(
    "WP-23 / P2-2: 净资产 = 0 时负债率返回 100（不掩盖风险）",
    near(lrZero, 100),
    `净资产=${dashZero.body?.metrics?.netWorth}, 负债率=${lrZero}（期望100）`
  );

  // 净资产 < 0：负债 > 资产
  await api("POST", "/api/accounts", { name: "TEST_小额资产", accountType: "savings", initialBalance: 50000 });
  const dashNeg = await api("GET", "/api/dashboard");
  const lrNeg = dashNeg.body?.metrics?.liabilityRatio;
  check(
    "WP-23 / P2-2: 净资产 < 0 时负债率返回 -1（资不抵债标记）",
    lrNeg === -1,
    `净资产=${dashNeg.body?.metrics?.netWorth}, 负债率=${lrNeg}（期望-1）`
  );

  // DashboardClient 对 -1 的展示
  check(
    "WP-23: DashboardClient 对 liabilityRatio=-1 展示「资不抵债」",
    dashClientSrc.includes("资不抵债") && dashClientSrc.includes('liabilityRatio === -1'),
    `DashboardClient 含资不抵债=${dashClientSrc.includes("资不抵债")}`
  );

  // 看板指标与手工验算一致（复用 M3 精确数据集）
  await resetAll();
  const accRes = await api("POST", "/api/accounts", { name: "TEST_现金账户", accountType: "savings", initialBalance: 100000 });
  const accId = accRes.body?.account?.id;
  await api("POST", "/api/transactions", { accountId: accId, amount: 50000, type: "income", category: "工资", transactionDate: new Date().toISOString() });

  const itemRes = await api("POST", "/api/investments", { code: "TEST000001", name: "TEST_基金", type: "fund", assetClass: "权益类", quantity: 10000, costPrice: 1.0 });
  const itemId = itemRes.body?.item?.id;
  await api("POST", `/api/investments/${itemId}/net-value`, { netValue: 1.2, valueDate: new Date().toISOString(), source: "manual" });

  await api("POST", "/api/physical-assets", { name: "TEST_车辆", assetType: "车辆", purchaseCost: 200000, valuation: 180000 });

  const insProt = await api("POST", "/api/insurances", { name: "TEST_重疾险", policyType: "protection", coverage: 5000000, cashValue: 0, premium: 8000, policyNo: "PICC2024ABCDE6789" });
  const insSav = await api("POST", "/api/insurances", { name: "TEST_年金险", policyType: "savings", coverage: 300000, cashValue: 45000, premium: 20000, policyNo: "12345678901234" });

  await api("POST", "/api/liabilities", { name: "TEST_车贷", liabilityType: "车贷", principal: 150000, monthlyPayment: 3000, interestRate: 4.5 });

  const dash = await api("GET", "/api/dashboard");
  const m = dash.body?.metrics || {};

  check(
    "WP-23: 看板总资产 = 现金150000 + 投资12000 + 实物180000 + 保险现金价值45000 = 387000",
    near(m.totalCash, 150000) && near(m.totalInvestment, 12000) && near(m.totalPhysical, 180000) &&
      near(m.totalInsuranceCashValue, 45000) && near(m.totalAssets, 387000),
    `现金=${m.totalCash}, 投资=${m.totalInvestment}, 实物=${m.totalPhysical}, 保险现金值=${m.totalInsuranceCashValue}, 总资产=${m.totalAssets}`
  );

  check(
    "WP-23: 净资产 = 总资产 - 总负债 = 237000",
    near(m.netWorth, 237000) && near(m.totalLiability, 150000),
    `净资产=${m.netWorth}（期望237000）, 总负债=${m.totalLiability}（期望150000）`
  );

  check(
    "WP-23: 保障型保额不计入总资产",
    near(m.totalInsuranceCoverage, 5300000) && near(m.totalAssets, 387000),
    `保额=${m.totalInsuranceCoverage}（期望5300000）, 总资产=${m.totalAssets}（未含保额）`
  );

  // ============================================================
  // M3 质检 P2 修复断言
  // ============================================================

  // P2-1: asset-targets POST 的 recordChange 显式区分 create/update，UPDATE 时补 oldValue
  const cfgCash = await api("POST", "/api/target-config", { assetClass: "现金", targetPercent: 30 });
  const cfgId = cfgCash.body?.config?.id;
  await api("POST", "/api/target-config", { assetClass: "现金", targetPercent: 40 });
  const histTarget = await api("GET", `/api/history?module=asset_target_config&page=1&pageSize=10`);
  const targetUpdates = (histTarget.body?.items || []).filter(
    (h: any) => h.tableName === "asset_target_config" && h.action === "UPDATE"
  );
  const hasOldValue = targetUpdates.some((h: any) => h.oldValue && h.oldValue.includes("30"));
  check(
    "P2-1: asset-targets UPDATE 时 recordChange 含 oldValue",
    targetUpdates.length > 0 && hasOldValue,
    `UPDATE 记录数=${targetUpdates.length}, oldValue 含 30=${hasOldValue}`
  );

  // P2-3: API 500 错误统一返回通用消息（不外泄 e.message）
  const apiFiles = [
    "src/app/api/accounts/route.ts",
    "src/app/api/transactions/route.ts",
    "src/app/api/investments/route.ts",
    "src/app/api/physical-assets/route.ts",
    "src/app/api/insurances/route.ts",
    "src/app/api/liabilities/route.ts",
    "src/app/api/dashboard/route.ts",
    "src/app/api/target-config/route.ts",
    "src/app/api/history/route.ts",
    "src/app/api/export/excel/route.ts",
    "src/app/api/backup/route.ts",
    "src/app/api/auth/route.ts",
  ];
  let leakedErrorCount = 0;
  for (const f of apiFiles) {
    const src = readSource(f);
    // 检查 catch 块是否直接返回 e.message
    if (/catch\s*\([^)]*\)\s*\{[\s\S]*?error:\s*e\.message/.test(src)) {
      leakedErrorCount++;
    }
  }
  check(
    "P2-3: API 500 错误不直接外泄 e.message",
    leakedErrorCount === 0,
    `检测到 ${leakedErrorCount} 个 API 文件仍在 catch 中返回 e.message`
  );

  // P2-4: PUT 端点 NaN 校验
  const paId = (await api("POST", "/api/physical-assets", { name: "TEST_NaN", assetType: "其他", purchaseCost: 100, valuation: 100 })).body?.item?.id;
  const paNaN = await api("PUT", `/api/physical-assets/${paId}`, { valuation: "not_a_number" });
  check(
    "P2-4: physical-assets PUT 非法数值返回 400",
    paNaN.status === 400,
    `status=${paNaN.status}, error=${paNaN.body?.error}`
  );

  const insId = (await api("POST", "/api/insurances", { name: "TEST_NaN", policyType: "savings", coverage: 1, cashValue: 1, premium: 1 })).body?.item?.id;
  const insNaN = await api("PUT", `/api/insurances/${insId}`, { premium: "bad" });
  check(
    "P2-4: insurances PUT 非法数值返回 400",
    insNaN.status === 400,
    `status=${insNaN.status}, error=${insNaN.body?.error}`
  );

  const liabId = (await api("POST", "/api/liabilities", { name: "TEST_NaN", liabilityType: "其他", principal: 1, monthlyPayment: 1, interestRate: 1 })).body?.item?.id;
  const liabNaN = await api("PUT", `/api/liabilities/${liabId}`, { principal: "xyz" });
  check(
    "P2-4: liabilities PUT 非法数值返回 400",
    liabNaN.status === 400,
    `status=${liabNaN.status}, error=${liabNaN.body?.error}`
  );

  // ============================================================
  // M1 / M2 / M3 核心回归
  // ============================================================

  // R1: 余额 = 期初 + 流水累计
  const rAcc = await api("POST", "/api/accounts", { name: "TEST_M1_回归", accountType: "savings", initialBalance: 10000 });
  const rAccId = rAcc.body?.account?.id;
  await api("POST", "/api/transactions", { accountId: rAccId, amount: 5000, type: "income", category: "工资", transactionDate: new Date().toISOString() });
  await api("POST", "/api/transactions", { accountId: rAccId, amount: 2000, type: "expense", category: "消费", transactionDate: new Date().toISOString() });
  const rBal = Number((await api("GET", `/api/accounts/${rAccId}`)).body?.account?.balance);
  check(
    "M1回归: 余额 = 期初 + 流水累计（10000 + 5000 - 2000 = 13000）",
    near(rBal, 13000),
    `实际余额=${rBal}（期望13000）`
  );

  // R2: 转账原子性
  const rAccB = await api("POST", "/api/accounts", { name: "TEST_M2_回归_B", accountType: "savings", initialBalance: 0 });
  const rTr = await api("POST", "/api/transfer", { fromAccountId: rAccId, toAccountId: rAccB.body?.account?.id, amount: 3000, transactionDate: new Date().toISOString() });
  const rBalA = Number((await api("GET", `/api/accounts/${rAccId}`)).body?.account?.balance);
  const rBalB = Number((await api("GET", `/api/accounts/${rAccB.body?.account?.id}`)).body?.account?.balance);
  check(
    "M2回归: 转账原子性（转出-3000 / 转入+3000，总额守恒）",
    rTr.ok && near(rBalA, 10000) && near(rBalB, 3000) && near(rBalA + rBalB, 13000),
    `A=${rBalA}(期望10000), B=${rBalB}(期望3000), 合计=${rBalA + rBalB}`
  );

  // R3: 净值唯一约束
  const nvBase = { netValue: 1.2, valueDate: new Date().toISOString(), source: "manual" };
  await api("POST", `/api/investments/${itemId}/net-value`, nvBase);
  await api("POST", `/api/investments/${itemId}/net-value`, nvBase);
  await api("POST", `/api/investments/${itemId}/net-value`, { ...nvBase, netValue: 1.25 });
  const nvRows = await prisma.investmentNetValueHistory.findMany({ where: { itemId } });
  const todayRows = nvRows.filter((r) => r.valueDate.toDateString() === new Date().toDateString());
  check(
    "M2回归: 净值唯一约束同日覆盖为最后一条",
    todayRows.length === 1 && Number(todayRows[0].netValue) === 1.25,
    `净值记录数=${nvRows.length}, 当日净值=${todayRows[0]?.netValue}（期望1.25）`
  );

  // R4: 软删除不参与聚合
  // 先创建一个真实投资标的并录入净值，使看板有非零投资总额
  const archiveItemRes = await api("POST", "/api/investments", { code: "TESTARCH001", name: "TEST_归档标的", type: "fund", assetClass: "权益类", quantity: 10000, costPrice: 1.0 });
  const archiveItemId = archiveItemRes.body?.item?.id;
  await api("POST", `/api/investments/${archiveItemId}/net-value`, { netValue: 2.0, valueDate: new Date().toISOString(), source: "manual" });
  const beforeArchive = Number((await api("GET", "/api/dashboard")).body?.metrics?.totalInvestment);

  // 执行归档（软删除）
  await api("DELETE", `/api/investments/${archiveItemId}`);

  const afterArchive = Number((await api("GET", "/api/dashboard")).body?.metrics?.totalInvestment);
  check(
    "M2回归: 软删除记录不参与看板聚合",
    near(afterArchive, beforeArchive - 20000, 1),
    `归档前=${beforeArchive}, 归档后=${afterArchive}（期望减少20000）`
  );

  // R5: 行情手动优先
  const syncSrc = readSource("src/lib/market-sync.ts");
  check(
    "M2回归: 行情手动优先（manualOverride=false 才自动同步）",
    syncSrc.includes("manualOverride: false"),
    `market-sync.ts 含 manualOverride: false=${syncSrc.includes("manualOverride: false")}`
  );

  // R6: 波动阈值 50%
  check(
    "M3回归: 波动告警阈值为 30%（与 verify-m3 一致）",
    /change\s*>\s*0\.3/.test(syncSrc),
    `market-sync.ts 含 change > 0.3=${/change\s*>\s*0\.3/.test(syncSrc)}`
  );

  // ---------- 清理 ----------
  await resetAll();

  // ---------- 输出 ----------
  console.log("\n" + "=".repeat(70));
  let passed = 0;
  for (const r of results) {
    const icon = r.passed ? "✅" : "❌";
    if (r.passed) passed++;
    console.log(`${icon} ${r.name}`);
    console.log(`   ${r.detail}`);
  }
  console.log("=".repeat(70));
  console.log(`\n========= ${passed}/${results.length} 通过 =========\n`);

  if (passed < results.length) {
    process.exit(1);
  }
}

main()
  .catch((e) => {
    console.error("自验脚本异常：", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
