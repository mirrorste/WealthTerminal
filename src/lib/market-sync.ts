import { prisma } from "./db";
import { spawn } from "child_process";

interface MarketPrice {
  code: string;
  name: string;
  price: number;
  priceDate: string;
}

function runAKShare(
  codes: string[],
  types?: Record<string, string>
): Promise<{ prices: MarketPrice[]; errors: string[] }> {
  return new Promise((resolve) => {
    const prices: MarketPrice[] = [];
    const errors: string[] = [];

    const scriptPath = process.cwd() + "/scripts/akshare_fetch.py";
    // 传入 types（code→type）让 Python 侧按类型选择取价源（bond 走债券净值，gold 走现货金）
    const payload = types && Object.keys(types).length > 0 ? { codes, types } : codes;
    // 兼容 Windows（无 python3 命令）与 Linux/Docker（python3）
    const py = spawn(process.platform === "win32" ? "python" : "python3", [scriptPath, JSON.stringify(payload)], {
      timeout: 120000,
    });

    let stdout = "";
    let stderr = "";

    py.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    py.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    py.on("close", (code) => {
      if (code !== 0) {
        errors.push(`Python进程退出码 ${code}：${stderr}`);
        resolve({ prices, errors });
        return;
      }
      try {
        const result = JSON.parse(stdout);
        if (result.error) {
          errors.push(result.error);
        }
        resolve({ prices: result.prices || [], errors });
      } catch {
        errors.push(`解析输出失败：${stdout.substring(0, 200)}`);
        resolve({ prices, errors });
      }
    });

    py.on("error", (err) => {
      errors.push(`启动Python失败：${err.message}`);
      resolve({ prices, errors });
    });
  });
}

// AKShare 基金历史净值（成立来全量，升序）。用于详情曲线与缺失数据回填
export async function fetchFundNavHistory(code: string): Promise<{
  points: { date: string; nav: number }[];
  error?: string;
}> {
  return new Promise((resolve) => {
    const scriptPath = process.cwd() + "/scripts/akshare_nav_history.py";
    const py = spawn(process.platform === "win32" ? "python" : "python3", [scriptPath, code], {
      timeout: 90000,
    });
    let stdout = "";
    let stderr = "";
    py.stdout.on("data", (d) => (stdout += d.toString()));
    py.stderr.on("data", (d) => (stderr += d.toString()));
    py.on("close", (c) => {
      if (c !== 0) {
        resolve({ points: [], error: `Python进程退出码 ${c}：${stderr.slice(0, 200)}` });
        return;
      }
      try {
        const result = JSON.parse(stdout);
        if (result.error) resolve({ points: [], error: result.error });
        else resolve({ points: result.points || [] });
      } catch {
        resolve({ points: [], error: `解析输出失败：${stdout.substring(0, 200)}` });
      }
    });
    py.on("error", (err) => resolve({ points: [], error: `启动Python失败：${err.message}` }));
  });
}

// 新浪基金实时估值（主数据源：无需 Python、可达性优于东财系，响应为 GBK 编码）
// 字段：[0]名称 [1]估值时间 [2]实时估值 [3]昨收 [4]- [5]- [6]涨跌幅% [7]日期 [8]- [9]-
export async function fetchPricesFromSina(codes: string[]): Promise<{ prices: MarketPrice[]; errors: string[] }> {
  const prices: MarketPrice[] = [];
  const errors: string[] = [];
  const results = await Promise.allSettled(
    codes.map(async (code) => {
      const res = await fetch(`https://hq.sinajs.cn/list=fu_${code}`, {
        headers: {
          Referer: "https://finance.sina.com.cn/",
          "User-Agent": "Mozilla/5.0",
        },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) return { code, error: `HTTP ${res.status}` };
      const buf = await res.arrayBuffer();
      // 名称为中文（GBK）；price/date 字段为 ASCII，故 gbk 不可用时降级 utf-8 仍不影响数值
      let text: string;
      try {
        text = new TextDecoder("gbk").decode(buf);
      } catch {
        text = new TextDecoder("utf-8").decode(buf);
      }
      const m = text.match(/"(.*)"/);
      if (!m) return { code, error: "响应格式异常" };
      const f = m[1].split(",");
      const price = parseFloat(f[2]);
      const date = f[7] || new Date().toISOString().slice(0, 10);
      if (!price || price <= 0) return { code, error: `无效净值 ${f[2]}` };
      return { code, name: f[0] || code, price, priceDate: date };
    })
  );
  for (const r of results) {
    if (r.status === "fulfilled") {
      const v = r.value as MarketPrice | { code: string; error: string };
      if (v && "price" in v) prices.push(v as MarketPrice);
      else if (v && "error" in v) errors.push(`${(v as { code: string }).code}: ${v.error}`);
    } else {
      errors.push(`新浪源失败: ${(r.reason as Error)?.message || String(r.reason)}`);
    }
  }
  return { prices, errors };
}

// HTTP fallback 获取基金净值（对单只标的）
async function fetchPriceHTTP(code: string): Promise<MarketPrice | null> {
  try {
    const url = `https://fundgz.1234567.com.cn/js/${code}.js?rt=${Date.now()}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) return null;
    const text = await res.text();
    const match = text.match(/jsonpgz\((.*)\)/);
    if (!match) return null;
    const data = JSON.parse(match[1]);
    return {
      code,
      name: data.name || code,
      price: parseFloat(data.dwjz),
      priceDate: data.jzrq || new Date().toISOString().split("T")[0],
    };
  } catch {
    return null;
  }
}

export async function syncMarketPrices(): Promise<{
  updated: number;
  total: number;
  errors: string[];
  alerts?: string[];
}> {
  // 同步 type=fund/bond/gold 且 manualOverride=false 的标的
  // - fund：股票/混合基金，新浪可覆盖
  // - gold：黄金 ETF（如 518880），新浪可覆盖其 ETF 净值
  // - bond：场外债券基金（如 006258），新浪不覆盖，走 AKShare 基金净值兜底
  const items = await prisma.investmentItem.findMany({
    where: {
      deletedAt: null,
      manualOverride: false,
      type: { in: ["fund", "bond", "gold"] },
    },
  });

  if (items.length === 0) {
    return { updated: 0, total: 0, errors: [] };
  }

  const codes = items.map((i) => i.code);

  // 多源优先级：新浪（fund 主源，无需 Python 且可达性好）→ AKShare（gold/bond/fund 兜底）→ 东财 fundgz HTTP（最后兜底）
  const prices: MarketPrice[] = [];
  const errors: string[] = [];
  const providers: Record<string, string> = {};
  const done = new Set<string>();

  const absorb = (
    result: { prices: MarketPrice[]; errors: string[] },
    provider: string,
    onlyCodes?: Set<string>
  ) => {
    for (const p of result.prices) {
      if (done.has(p.code)) continue;
      if (onlyCodes && !onlyCodes.has(p.code)) continue;
      prices.push(p);
      providers[p.code] = provider;
      done.add(p.code);
    }
    for (const err of result.errors) {
      const codeMatch = err.match(/^([^:]+):/);
      const code = codeMatch?.[1];
      if (!code || done.has(code)) continue;
      errors.push(err);
    }
  };

  // 1) 新浪源：fund + gold（黄金 ETF）类标的（新浪不覆盖场外债券基金）
  const sinaCodes = new Set(
    items.filter((i) => i.type === "fund" || i.type === "gold").map((i) => i.code)
  );
  if (sinaCodes.size > 0) {
    absorb(await fetchPricesFromSina(Array.from(sinaCodes)), "sina", sinaCodes);
  }

  // 2) AKShare Python 兜底（剩余未成功的标的，按类型选择取价源）
  const remainingAfterSina = codes.filter((c) => !done.has(c));
  if (remainingAfterSina.length > 0) {
    // 黄金 ETF 在天天基金有净值数据，按 fund 分支取最新单位净值；
    // bond 走 bond 分支（债券基金净值）；其余按原始 type
    const typeMap: Record<string, string> = {};
    for (const c of remainingAfterSina) {
      const it = items.find((x) => x.code === c);
      typeMap[c] = it && it.type === "gold" ? "fund" : (it?.type || "fund");
    }
    absorb(await runAKShare(remainingAfterSina, typeMap), "akshare", new Set(remainingAfterSina));
  }

  // 3) 东财 fundgz HTTP 最后兜底（逐只）
  const remainingAfterAk = codes.filter((c) => !done.has(c));
  for (const code of remainingAfterAk) {
    const httpPrice = await fetchPriceHTTP(code);
    if (httpPrice) {
      prices.push(httpPrice);
      providers[code] = "fundgz";
      done.add(code);
    } else {
      errors.push(`${code}: 新浪、AKShare 与东财 HTTP 均失败`);
    }
  }

  let updated = 0;
  const alerts: string[] = [];

  for (const p of prices) {
    const priceNum = parseFloat(String(p.price));
    if (!priceNum || priceNum <= 0) continue;

    // P2-5 修复：异常波动阈值 30%（应对除权除息场景）
    const prev = await prisma.investmentMarketPrice.findFirst({
      where: { code: p.code },
      orderBy: { priceDate: "desc" },
    });
    if (prev) {
      const prevPrice = Number(prev.price);
      const change = Math.abs(priceNum - prevPrice) / prevPrice;
      if (change > 0.3) {
        alerts.push(`${p.code} 异常波动 ${(change * 100).toFixed(1)}%（可能为除权除息，请核实）`);
      }
    }

    await prisma.investmentMarketPrice.upsert({
      where: {
        code_priceDate: {
          code: p.code,
          priceDate: new Date(p.priceDate),
        },
      },
      update: { price: priceNum, name: p.name, providerName: providers[p.code] || "akshare", updatedAt: new Date() },
      create: {
        code: p.code,
        name: p.name,
        price: priceNum,
        priceDate: new Date(p.priceDate),
        source: "api",
        providerName: providers[p.code] || "akshare",
      },
    });

    // 同时写入净值历史
    const item = items.find((i) => i.code === p.code);
    if (item) {
      await prisma.investmentNetValueHistory.upsert({
        where: {
          itemId_valueDate: {
            itemId: item.id,
            valueDate: new Date(p.priceDate),
          },
        },
        update: { netValue: priceNum },
        create: {
          itemId: item.id,
          netValue: priceNum,
          valueDate: new Date(p.priceDate),
          source: "api",
        },
      });
    }

    updated++;
  }

  return {
    updated,
    total: items.length,
    errors,
    alerts: alerts.length > 0 ? alerts : undefined,
  };
}
