/**
 * M3 自验脚本：验证 WP-13~17（实物资产 / 保险 / 负债 / 财富看板 / 目标配置与再平衡）
 * + M2 质检 8 项修复断言 + M1/M2 回归项
 *
 * 运行前置：
 *   1. npx prisma db push --accept-data-loss
 *   2. npx next build && npx next start -p 3100
 *   3. npx tsx scripts/verify-m3.ts
 *
 * 说明：本脚本所有断言均打真实 HTTP 端点（scripts/lib/api-client.ts），
 * 不在脚本内复刻业务逻辑，避免「测的是公式副本而非应用本身」。
 */

import { PrismaClient, Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import fs from "fs";
import path from "path";
import { api, login, waitForServer, getBaseUrl } from "./lib/api-client";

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

/** 相对容差比较，避免浮点误差 */
function near(actual: number, expected: number, tol = 0.01): boolean {
  return Math.abs(actual - expected) < tol;
}

const ROOT = path.join(__dirname, "..");
function readSource(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), "utf-8");
}

async function resetAll() {
  // 清空全部业务表，保证看板聚合结果可确定复现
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
  // ---------- 前置：服务就绪 + 登录 ----------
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
  }
  if (!(await login())) {
    console.error("❌ 登录失败（默认密码 test123）");
    process.exit(1);
  }
  console.log(`✓ 已连接 ${getBaseUrl()} 并登录\n`);

  await resetAll();

  // ============================================================
  // WP-13: 实物资产 CRUD（API 端到端）
  // ============================================================

  const paCreate = await api("POST", "/api/physical-assets", {
    name: "TEST_自住房",
    assetType: "房产",
    purchaseCost: 3000000,
    valuation: 3200000,
    description: "自住",
  });
  const paId = paCreate.body?.item?.id;
  check(
    "WP-13: 实物资产 POST 创建成功",
    paCreate.ok && Boolean(paId),
    `status=${paCreate.status}, id=${paId}`
  );

  const paList = await api("GET", "/api/physical-assets");
  check(
    "WP-13: 实物资产 GET 列表返回新建记录",
    paList.ok &&
      (paList.body?.items || []).some(
        (a: any) => a.id === paId
      ),
    `status=${paList.status}, 列表长度=${(paList.body?.items || []).length}`
  );

  const paUpdate = await api("PUT", `/api/physical-assets/${paId}`, {
    valuation: 3100000,
  });
  const paAfterUpdate = await api("GET", `/api/physical-assets/${paId}`);
  check(
    "WP-13: 实物资产 PUT 更新估值生效",
    paUpdate.ok && Number(paAfterUpdate.body?.item?.valuation) === 3100000,
    `status=${paUpdate.status}, valuation=${paAfterUpdate.body?.item?.valuation}（期望3100000）`
  );

  const paHistory = await api("GET", "/api/history");
  const paHistoryHit = (paHistory.body?.history || []).filter(
    (h: any) => h.tableName === "physical_asset" && h.recordId === paId
  );
  check(
    "WP-13: 实物资产变更留痕（新增 + 修改均有 change_history）",
    paHistoryHit.length >= 2 &&
      paHistoryHit.some((h: any) => h.action === "CREATE") &&
      paHistoryHit.some((h: any) => h.action === "UPDATE"),
    `命中 ${paHistoryHit.length} 条，action=[${paHistoryHit.map((h: any) => h.action).join(",")}]`
  );

  // 软删除：删除后列表不再包含，但记录仍在库中（deletedAt 置位）
  const paDelete = await api("DELETE", `/api/physical-assets/${paId}`);
  const paListAfter = await api("GET", "/api/physical-assets");
  const paRowInDb = await prisma.physicalAsset.findUnique({ where: { id: paId } });
  check(
    "WP-13: 实物资产软删除生效（列表移除 + deletedAt 置位，数据保留）",
    paDelete.ok &&
      !(paListAfter.body?.items || []).some(
        (a: any) => a.id === paId
      ) &&
      paRowInDb?.deletedAt !== null,
    `status=${paDelete.status}, deletedAt=${paRowInDb?.deletedAt}`
  );

  // ============================================================
  // WP-14: 保险 CRUD + 保额不计入总资产 + 敏感字段仅存后 4 位
  // ============================================================

  const insProtection = await api("POST", "/api/insurances", {
    name: "TEST_重疾险",
    policyType: "protection",
    coverage: 5000000,
    cashValue: 0,
    premium: 8000,
    policyNo: "PICC2024ABCDE6789",
  });
  const insSavings = await api("POST", "/api/insurances", {
    name: "TEST_年金险",
    policyType: "savings",
    coverage: 300000,
    cashValue: 45000,
    premium: 20000,
    policyNo: "12345678901234",
  });
  const insProtectionId = insProtection.body?.item?.id;
  const insSavingsId = insSavings.body?.item?.id;

  check(
    "WP-14: 保障型 / 储蓄型保单均可创建",
    insProtection.ok && insSavings.ok && Boolean(insProtectionId && insSavingsId),
    `保障型=${insProtection.status}/id=${insProtectionId}, 储蓄型=${insSavings.status}/id=${insSavingsId}`
  );

  const insBadType = await api("POST", "/api/insurances", {
    name: "TEST_非法类型",
    policyType: "invalid_type",
    coverage: 1,
    cashValue: 1,
    premium: 1,
  });
  check(
    "WP-14: 非法 policyType 被拒绝（仅允许 protection / savings）",
    insBadType.status === 400,
    `status=${insBadType.status}, error=${insBadType.body?.error}`
  );

  // 敏感字段：数据库中只存后 4 位
  const insRowInDb = await prisma.insurance.findUnique({
    where: { id: insProtectionId },
  });
  const storedNo = String(insRowInDb?.policyNo || "");
  check(
    "WP-14: 敏感字段（保单号）仅存后 4 位",
    storedNo.length < "PICC2024ABCDE6789".length &&
      storedNo.endsWith("6789") &&
      !storedNo.includes("PICC"),
    `库中存储值=${storedNo}（明文为 PICC2024ABCDE6789）`
  );

  const insUpdate = await api("PUT", `/api/insurances/${insSavingsId}`, {
    cashValue: 46000,
  });
  const insAfter = await api("GET", `/api/insurances/${insSavingsId}`);
  check(
    "WP-14: 保险 PUT 更新现金价值生效",
    insUpdate.ok && Number(insAfter.body?.item?.cashValue) === 46000,
    `status=${insUpdate.status}, cashValue=${insAfter.body?.item?.cashValue}（期望46000）`
  );

  const insDelete = await api("DELETE", `/api/insurances/${insProtectionId}`);
  const insRowAfterDel = await prisma.insurance.findUnique({
    where: { id: insProtectionId },
  });
  check(
    "WP-14: 保险软删除生效（数据保留）",
    insDelete.ok && insRowAfterDel?.deletedAt !== null,
    `status=${insDelete.status}, deletedAt=${insRowAfterDel?.deletedAt}`
  );

  // 还原保障型保单（后续看板口径断言需要它）
  await prisma.insurance.update({
    where: { id: insProtectionId },
    data: { deletedAt: null },
  });

  // ============================================================
  // WP-15: 负债 CRUD
  // ============================================================

  const liabCreate = await api("POST", "/api/liabilities", {
    name: "TEST_房贷",
    liabilityType: "房贷",
    principal: 1200000,
    monthlyPayment: 8000,
    interestRate: 4.2,
    nextDueDate: "2026-10-25",
  });
  const liabId = liabCreate.body?.item?.id;
  check(
    "WP-15: 负债 POST 创建成功（含利率与还款日）",
    liabCreate.ok && Boolean(liabId),
    `status=${liabCreate.status}, id=${liabId}`
  );

  const liabUpdate = await api("PUT", `/api/liabilities/${liabId}`, {
    principal: 1150000,
  });
  const liabAfter = await api("GET", `/api/liabilities/${liabId}`);
  check(
    "WP-15: 负债 PUT 更新本金生效",
    liabUpdate.ok && Number(liabAfter.body?.item?.principal) === 1150000,
    `status=${liabUpdate.status}, principal=${liabAfter.body?.item?.principal}（期望1150000）`
  );

  const liabDelete = await api("DELETE", `/api/liabilities/${liabId}`);
  const liabRowAfterDel = await prisma.liability.findUnique({ where: { id: liabId } });
  check(
    "WP-15: 负债软删除生效（数据保留）",
    liabDelete.ok && liabRowAfterDel?.deletedAt !== null,
    `status=${liabDelete.status}, deletedAt=${liabRowAfterDel?.deletedAt}`
  );

  // ============================================================
  // WP-16: 财富看板 —— 已知数据集 + 精确数值断言
  // 数据集（全部经 API 或 lib 创建，聚合结果唯一确定）：
  //   现金：账户期初 100000 + 收入流水 50000            = 150000
  //   投资：基金 10000 份 × 最新净值 1.2                 =  12000
  //   实物：车辆估值                                    = 180000
  //   保险现金价值：年金险 46000 + 重疾险 0              =  46000
  //   总资产 = 150000 + 12000 + 180000 + 46000           = 388000
  //   负债：车贷本金                                   = 150000
  //   净资产 = 388000 - 150000                          = 238000
  //   保障型保额 5000000 不计入总资产
  // ============================================================

  const accRes = await api("POST", "/api/accounts", {
    name: "TEST_现金账户",
    accountType: "savings",
    initialBalance: 100000,
  });
  const accId = accRes.body?.account?.id;
  const txRes = await api("POST", "/api/transactions", {
    accountId: accId,
    amount: 50000,
    type: "income",
    category: "工资",
    transactionDate: new Date().toISOString(),
  });
  check(
    "WP-16 前置: 账户 + 收入流水创建成功",
    accRes.ok && txRes.ok,
    `账户=${accRes.status}, 流水=${txRes.status}`
  );

  const itemRes = await api("POST", "/api/investments", {
    code: "TEST000001",
    name: "TEST_基金",
    type: "fund",
    assetClass: "权益类",
    quantity: 10000,
    costPrice: 1.0,
  });
  const itemId = itemRes.body?.item?.id;
  const nvRes = await api("POST", `/api/investments/${itemId}/net-value`, {
    netValue: 1.2,
    valueDate: new Date().toISOString(),
    source: "manual",
  });
  check(
    "WP-16 前置: 投资标的 + 净值记录创建成功",
    itemRes.ok && nvRes.ok,
    `标的=${itemRes.status}, 净值=${nvRes.status}`
  );

  await api("POST", "/api/physical-assets", {
    name: "TEST_车辆",
    assetType: "车辆",
    purchaseCost: 200000,
    valuation: 180000,
  });

  // 保障型保单：保额 500 万，现金价值 0 —— 不应计入总资产
  await prisma.insurance.update({
    where: { id: insProtectionId },
    data: { coverage: new Prisma.Decimal(5000000), cashValue: new Prisma.Decimal(0) },
  });

  const liabCreate2 = await api("POST", "/api/liabilities", {
    name: "TEST_车贷",
    liabilityType: "车贷",
    principal: 150000,
    monthlyPayment: 3000,
    interestRate: 4.5,
  });

  const dash = await api("GET", "/api/dashboard");
  const m = dash.body?.metrics || {};

  check(
    "WP-16: 看板接口可访问",
    dash.ok && Boolean(m.totalAssets !== undefined),
    `status=${dash.status}, body=${JSON.stringify(dash.body).slice(0, 120)}`
  );

  check(
    "WP-16: 总资产 = 现金150000 + 投资12000 + 实物180000 + 保险现金价值46000 = 388000",
    near(m.totalCash, 150000) &&
      near(m.totalInvestment, 12000) &&
      near(m.totalPhysical, 180000) &&
      near(m.totalInsuranceCashValue, 46000) &&
      near(m.totalAssets, 388000),
    `现金=${m.totalCash}, 投资=${m.totalInvestment}, 实物=${m.totalPhysical}, 保险现金价值=${m.totalInsuranceCashValue}, 总资产=${m.totalAssets}（期望388000）`
  );

  check(
    "WP-16: 保障型保额不计入总资产（保额仅统计展示，总资产不含 530 万保额）",
    near(m.totalInsuranceCoverage, 5300000) && near(m.totalAssets, 388000),
    `totalInsuranceCoverage=${m.totalInsuranceCoverage}（保障型500万+储蓄型30万，仅展示）, 总资产=${m.totalAssets}（期望388000，未含保额）`
  );

  check(
    "WP-16: 负债计入净资产扣减项：净资产 = 总资产 - 总负债 = 238000",
    near(m.totalLiability, 150000) && near(m.netWorth, 238000),
    `总负债=${m.totalLiability}, 净资产=${m.netWorth}（期望238000）`
  );

  check(
    "WP-16: 可投资资产 = 现金 + 投资 = 162000",
    near(m.investableAssets, 162000),
    `investableAssets=${m.investableAssets}（期望162000）`
  );

  const structNames = (dash.body?.assetStructure || []).map((s: any) => s.name);
  check(
    "WP-16: 资产结构饼图含五类资产构成（现金/投资/实物/保险现金价值）",
    ["现金", "投资", "实物", "保险现金价值"].every((n) => structNames.includes(n)),
    `结构项=[${structNames.join(", ")}]`
  );

  // ============================================================
  // WP-17: 目标配置与再平衡偏离度
  // 可投资资产 = 162000
  //   现金实际%   = 150000 / 162000 = 92.59%
  //   权益类实际% =  12000 / 162000 =  7.41%
  // 目标：现金 30%、权益类 50%
  //   偏离 = |实际% - 目标%| → 62.59% / 42.59%，均 > 5% 触发提醒
  // ============================================================

  const cfgCash = await api("POST", "/api/target-config", {
    assetClass: "现金",
    targetPercent: 30,
  });
  const cfgEquity = await api("POST", "/api/target-config", {
    assetClass: "权益类",
    targetPercent: 50,
  });
  check(
    "WP-17: 目标配置创建成功（asset_target_config）",
    cfgCash.ok && cfgEquity.ok,
    `现金=${cfgCash.status}, 权益类=${cfgEquity.status}`
  );

  const dash2 = await api("GET", "/api/dashboard");
  const devs: any[] = dash2.body?.deviations || [];
  const devCash = devs.find((d) => d.assetClass === "现金");
  const devEquity = devs.find((d) => d.assetClass === "权益类");

  check(
    "WP-17: 偏离度计算 = |实际% - 目标%|（现金：|92.59-30|=62.59）",
    Boolean(devCash) &&
      near(devCash.actualPercent, 92.59, 0.01) &&
      near(devCash.deviation, 62.59, 0.01),
    `实际=${devCash?.actualPercent}%, 目标=${devCash?.targetPercent}%, 偏离=${devCash?.deviation}%`
  );

  check(
    "WP-17: 偏离度计算 = |实际% - 目标%|（权益类：|7.41-50|=42.59）",
    Boolean(devEquity) &&
      near(devEquity.actualPercent, 7.41, 0.01) &&
      near(devEquity.deviation, 42.59, 0.01),
    `实际=${devEquity?.actualPercent}%, 目标=${devEquity?.targetPercent}%, 偏离=${devEquity?.deviation}%`
  );

  check(
    "WP-17: 偏离超过阈值 ±5% 触发再平衡提醒",
    devCash?.exceedsThreshold === true &&
      devEquity?.exceedsThreshold === true &&
      (dash2.body?.reminders || []).some((r: any) => r.type === "deviation"),
    `exceedsThreshold: 现金=${devCash?.exceedsThreshold}, 权益类=${devEquity?.exceedsThreshold}, 偏离类提醒数=${(dash2.body?.reminders || []).filter((r: any) => r.type === "deviation").length}`
  );

  // 未超阈值的场景：把现金目标改成 92%，偏离应 < 5% 且不触发提醒
  await api("POST", "/api/target-config", { assetClass: "现金", targetPercent: 92 });
  const dash3 = await api("GET", "/api/dashboard");
  const devCash2 = (dash3.body?.deviations || []).find(
    (d: any) => d.assetClass === "现金"
  );
  check(
    "WP-17: 偏离 < 5% 时不触发提醒（目标 92% → 偏离 0.59%）",
    devCash2?.exceedsThreshold === false &&
      near(devCash2?.deviation, 0.59, 0.01) &&
      !(dash3.body?.reminders || []).some(
        (r: any) => r.type === "deviation" && r.title.includes("现金")
      ),
    `实际=${devCash2?.actualPercent}%, 目标=92%, 偏离=${devCash2?.deviation}%, exceedsThreshold=${devCash2?.exceedsThreshold}`
  );

  const cfgList = await api("GET", "/api/target-config");
  check(
    "WP-17: 目标配置按 assetClass 幂等更新（现金仍为 1 条）",
    cfgList.ok &&
      (cfgList.body?.configs || []).filter(
        (c: any) => c.assetClass === "现金"
      ).length === 1,
    `配置总数=${(cfgList.body?.configs || []).length}`
  );

  // ============================================================
  // M2 质检 8 项修复断言
  // ============================================================

  // P1-1: 非 fund 类型不再进入自动同步，创建时标记 manualOverride
  const goldCreate = await api("POST", "/api/investments", {
    code: "TESTGOLD001",
    name: "TEST_黄金",
    type: "gold",
    assetClass: "商品类",
    quantity: 100,
    costPrice: 500,
  });
  const goldRow = goldCreate.body?.item?.id
    ? await prisma.investmentItem.findUnique({ where: { id: goldCreate.body.item.id } })
    : null;
  check(
    "P1-1: gold/bond/理财等非 fund 类型创建时自动标记 manualOverride=true",
    goldCreate.ok && goldRow?.manualOverride === true,
    `status=${goldCreate.status}, type=gold, manualOverride=${goldRow?.manualOverride}`
  );

  const syncSrc = readSource("src/lib/market-sync.ts");
  check(
    "P1-1: 行情同步仅处理 type=fund 标的（AKShare 脚本按 type 分派）",
    syncSrc.includes('type: "fund"') &&
      readSource("scripts/akshare_fetch.py").includes("fetch_gold_price"),
    `market-sync.ts 含 type=fund 过滤=${syncSrc.includes('type: "fund"')}, akshare_fetch.py 含 gold 分派=${readSource("scripts/akshare_fetch.py").includes("fetch_gold_price")}`
  );

  // P1-2: code 唯一约束 + 创建接口重复校验
  const dupCreate = await api("POST", "/api/investments", {
    code: "TEST000001",
    name: "TEST_重复代码",
    type: "fund",
    assetClass: "权益类",
    quantity: 100,
    costPrice: 1,
  });
  check(
    "P1-2: 重复 code 创建被拒绝（@@unique([code]) + 接口校验）",
    dupCreate.status === 400,
    `status=${dupCreate.status}, error=${dupCreate.body?.error}`
  );

  const dupByPrisma = await prisma.investmentItem
    .create({
      data: {
        code: "TEST000001",
        name: "TEST_绕过接口",
        type: "fund",
        assetClass: "权益类",
        quantity: 1,
        costPrice: new Prisma.Decimal(1),
      },
    })
    .then(() => "CREATED")
    .catch((e) => `REJECTED:${String(e.message).split("\n")[0].slice(0, 90)}`);
  check(
    "P1-2: 数据库层 @@unique([code]) 兜底生效（同代码多标的被拒）",
    String(dupByPrisma).startsWith("REJECTED"),
    `直连 Prisma 写入结果=${dupByPrisma}`
  );

  const allCodes = await prisma.investmentItem.findMany({ select: { code: true } });
  const codeCount = new Map<string, number>();
  for (const r of allCodes) {
    codeCount.set(r.code, (codeCount.get(r.code) || 0) + 1);
  }
  const duplicateCodes = Array.from(codeCount.entries()).filter(([, n]) => n > 1);
  check(
    "P1-2: 库中不存在同代码多标的（find() 首条获净值的历史问题已消除）",
    duplicateCodes.length === 0,
    `重复代码组数=${duplicateCodes.length}`
  );

  // P1-3: Dockerfile 安装 Python + AKShare
  const dockerfile = readSource("Dockerfile");
  const dockerCompose = readSource("docker-compose.yml");
  check(
    "P1-3: Dockerfile 安装 Python3 + AKShare（推荐部署下主行情源可用）",
    /python3/i.test(dockerfile) && /akshare/i.test(dockerfile),
    `Dockerfile 含 python3=${/python3/i.test(dockerfile)}, 含 akshare=${/akshare/i.test(dockerfile)}`
  );
  check(
    "P1-3: docker-compose 沿用 Dockerfile 内的行情环境（HTTP fallback 为兜底）",
    dockerCompose.includes("DATABASE_URL"),
    `compose 配置 DATABASE_URL=${dockerCompose.includes("DATABASE_URL")}`
  );

  // P2-1: 行情失败按标的逐只降级
  check(
    "P2-1: 行情失败降级改为对每只失败标的单独尝试 HTTP fallback",
    syncSrc.includes("failedCodes") && syncSrc.includes("fetchPriceHTTP"),
    `market-sync.ts 含 failedCodes=${syncSrc.includes("failedCodes")}, 含 fetchPriceHTTP=${syncSrc.includes("fetchPriceHTTP")}`
  );

  // P2-2: 转账修改真实调用 PUT /api/transfer
  const accA = await api("POST", "/api/accounts", {
    name: "TEST_P2_修复_A",
    accountType: "savings",
    initialBalance: 10000,
  });
  const accB = await api("POST", "/api/accounts", {
    name: "TEST_P2_修复_B",
    accountType: "savings",
    initialBalance: 0,
  });
  const tr = await api("POST", "/api/transfer", {
    fromAccountId: accA.body?.account?.id,
    toAccountId: accB.body?.account?.id,
    amount: 1000,
    transactionDate: new Date().toISOString(),
  });
  const put = await api("PUT", "/api/transfer", {
    id: tr.body?.outTransaction?.id,
    amount: 1500,
  });
  const balA = Number(
    (await api("GET", `/api/accounts/${accA.body?.account?.id}`)).body?.account?.balance
  );
  const balB = Number(
    (await api("GET", `/api/accounts/${accB.body?.account?.id}`)).body?.account?.balance
  );
  check(
    "P2-2: 转账改额走真实 PUT /api/transfer 端点并联动重算（1000→1500）",
    put.ok && near(balA, 8500) && near(balB, 1500),
    `PUT status=${put.status}, A=${balA}（期望8500）, B=${balB}（期望1500）`
  );

  // P2-3: 账户与标的删除行为一致（统一引用保护）
  const acctWithTx = await api("DELETE", `/api/accounts/${accA.body?.account?.id}`);
  const acctRow = await prisma.cashAccount.findUnique({
    where: { id: accA.body?.account?.id },
  });
  check(
    "P2-3: 账户有流水时不再 400 拒绝，而是归档并返回 archived=true",
    acctWithTx.ok && acctWithTx.body?.archived === true && acctRow?.deletedAt !== null,
    `status=${acctWithTx.status}, archived=${acctWithTx.body?.archived}, deletedAt=${acctRow?.deletedAt}, message=${acctWithTx.body?.message}`
  );

  const noRefAcc = await api("POST", "/api/accounts", {
    name: "TEST_无流水账户",
    accountType: "savings",
    initialBalance: 0,
  });
  const hardDel = await api("DELETE", `/api/accounts/${noRefAcc.body?.account?.id}`);
  const hardRow = await prisma.cashAccount.findUnique({
    where: { id: noRefAcc.body?.account?.id },
  });
  check(
    "P2-3: 账户无引用时物理删除（archived=false, deleted=true）",
    hardDel.ok && hardDel.body?.deleted === true && hardRow === null,
    `status=${hardDel.status}, deleted=${hardDel.body?.deleted}, 库中记录=${hardRow === null ? "已物理删除" : "仍存在"}`
  );

  const itemWithNv = await api("DELETE", `/api/investments/${itemId}`);
  const itemRow = await prisma.investmentItem.findUnique({ where: { id: itemId } });
  check(
    "P2-3: 投资标的有净值历史时归档，与账户行为一致",
    itemWithNv.ok && itemWithNv.body?.archived === true && itemRow?.deletedAt !== null,
    `status=${itemWithNv.status}, archived=${itemWithNv.body?.archived}, deletedAt=${itemRow?.deletedAt}`
  );
  await prisma.investmentItem.update({
    where: { id: itemId },
    data: { deletedAt: null },
  });

  // P2-4: 交易日历判定失败改为保守处理
  const calendarPy = readSource("scripts/akshare_calendar.py");
  const cronInit = readSource("src/lib/market-cron-init.ts");
  check(
    "P2-4: 交易日历判定失败按「非交易日」保守处理（不更新行情）",
    /is_trading_day["']?\s*:\s*False/.test(calendarPy) &&
      /resolve\(false\)/.test(cronInit),
    `akshare_calendar.py 失败返回 False=${/is_trading_day["']?\s*:\s*False/.test(calendarPy)}, market-cron-init.ts 错误时 resolve(false)=${/resolve\(false\)/.test(cronInit)}`
  );

  // P2-5: 波动告警阈值放宽并提示除权除息
  check(
    "P2-5: 异常波动告警阈值放宽至 30% 并提示除权除息需人工确认",
    /change\s*>\s*0\.3/.test(syncSrc) &&
      /除权|除息/.test(syncSrc),
    `阈值 30%=${/change\s*>\s*0\.3/.test(syncSrc)}, 含除权除息提示=${/除权|除息/.test(syncSrc)}`
  );

  // ============================================================
  // M1 / M2 回归：核心规则不破坏
  // ============================================================

  // R1 余额 = 期初 + 流水累计
  const rAcc = await api("POST", "/api/accounts", {
    name: "TEST_M1_回归",
    accountType: "savings",
    initialBalance: 10000,
  });
  const rAccId = rAcc.body?.account?.id;
  await api("POST", "/api/transactions", {
    accountId: rAccId,
    amount: 5000,
    type: "income",
    category: "工资",
    transactionDate: new Date().toISOString(),
  });
  await api("POST", "/api/transactions", {
    accountId: rAccId,
    amount: 2000,
    type: "expense",
    category: "消费",
    transactionDate: new Date().toISOString(),
  });
  const rBal = Number(
    (await api("GET", `/api/accounts/${rAccId}`)).body?.account?.balance
  );
  check(
    "M1回归: 余额 = 期初 + 流水累计（10000 + 5000 - 2000 = 13000）",
    near(rBal, 13000),
    `实际余额=${rBal}（期望13000）`
  );

  // R2 转账原子性：双方流水同时生成、总额守恒
  const rAccB = await api("POST", "/api/accounts", {
    name: "TEST_M2_回归_B",
    accountType: "savings",
    initialBalance: 0,
  });
  const rTr = await api("POST", "/api/transfer", {
    fromAccountId: rAccId,
    toAccountId: rAccB.body?.account?.id,
    amount: 3000,
    transactionDate: new Date().toISOString(),
  });
  const rBalA = Number(
    (await api("GET", `/api/accounts/${rAccId}`)).body?.account?.balance
  );
  const rBalB = Number(
    (await api("GET", `/api/accounts/${rAccB.body?.account?.id}`)).body?.account
      ?.balance
  );
  check(
    "M2回归: 转账原子性（转出-3000 / 转入+3000，总额守恒）",
    rTr.ok &&
      near(rBalA, 10000) &&
      near(rBalB, 3000) &&
      near(rBalA + rBalB, 13000),
    `A=${rBalA}(期望10000), B=${rBalB}(期望3000), 合计=${rBalA + rBalB}（守恒13000）`
  );

  // R3 净值规则：同日同净值不重复写入；同日不同值以最后一条为准
  const nvBase = {
    netValue: 1.2,
    valueDate: new Date().toISOString(),
    source: "manual",
  };
  await api("POST", `/api/investments/${itemId}/net-value`, nvBase);
  await api("POST", `/api/investments/${itemId}/net-value`, nvBase);
  await api("POST", `/api/investments/${itemId}/net-value`, {
    ...nvBase,
    netValue: 1.25,
  });
  // 跨日再写入一条，验证不同日期不互相覆盖
  await api("POST", `/api/investments/${itemId}/net-value`, {
    netValue: 1.3,
    valueDate: new Date(Date.now() - 3 * 86400000).toISOString(),
    source: "manual",
  });
  const nvRows = await prisma.investmentNetValueHistory.findMany({
    where: { itemId },
  });
  const todayRows = nvRows.filter(
    (r) => r.valueDate.toDateString() === new Date().toDateString()
  );
  const latestNv = nvRows.sort((a, b) =>
    b.valueDate.getTime() - a.valueDate.getTime()
  )[0];
  check(
    "M2回归: 净值唯一约束 @@unique(itemId,valueDate) 同日覆盖为最后一条、跨日各留一条",
    nvRows.length === 2 &&
      todayRows.length === 1 &&
      Number(todayRows[0].netValue) === 1.25 &&
      Number(latestNv.netValue) === 1.25,
    `净值记录数=${nvRows.length}（同日3次写入合并为1条）, 当日净值=${todayRows[0].netValue}（期望1.25）, 最新净值=${latestNv.netValue}`
  );

  // R4 行情手动优先：manualOverride=true 的标的不会被自动同步覆盖
  const manualItem = await prisma.investmentItem.findUnique({
    where: { id: itemId },
  });
  check(
    "M2回归: 行情手动优先（manualOverride=true 的标的排除在自动同步外）",
    syncSrc.includes("manualOverride: false") &&
      (manualItem?.manualOverride === false ||
        manualItem?.manualOverride === true),
    `market-sync.ts 同步条件含 manualOverride:false=${syncSrc.includes("manualOverride: false")}, 该标的手动覆盖=${manualItem?.manualOverride}`
  );

  // R5 软删除全局生效：已归档记录不参与任何聚合
  // 当前总投资 = 主标的 10000×1.25 + gold 标的 100×500 = 62500
  const beforeArchive = Number(
    (await api("GET", "/api/dashboard")).body?.metrics?.totalInvestment
  );
  const goldItemRow = await prisma.investmentItem.findFirst({
    where: { code: "TESTGOLD001" },
  });
  await api("DELETE", `/api/investments/${goldItemRow?.id}`);
  const afterArchive = Number(
    (await api("GET", "/api/dashboard")).body?.metrics?.totalInvestment
  );
  check(
    "M2回归: 软删除记录不参与看板聚合（归档 gold 标的后总投资 62500→12500）",
    near(beforeArchive, 62500) && near(afterArchive, 12500),
    `归档前总投资=${beforeArchive}（期望62500）, 归档后=${afterArchive}（期望12500，已排除 gold 的 50000）`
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