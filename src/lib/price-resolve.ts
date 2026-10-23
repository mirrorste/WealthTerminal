// 统一取价与 stale 语义（仿 fundtool _resolve_holding_nav 的降级决策表）
// - 有净值历史：用最新净值；source=manual 视为 stale（自动行情被暂停，数据可能过期）
// - 无净值但本地有行情：用最新行情，stale=false
// - 都没有：price=null，stale=true（不再用成本价冒充现价）

// 兼容 Prisma Decimal（含 toNumber）与原始 string/number
type Dec = string | number | { toNumber(): number };

export interface PriceResolveInput {
  latestNv: { netValue: Dec; valueDate: Date; source: string } | null;
  latestPrice: { price: Dec; priceDate: Date } | null;
}

function toNum(v: Dec): number {
  return typeof v === "object" && v !== null && "toNumber" in v ? v.toNumber() : Number(v);
}

export interface PriceResolution {
  price: number | null;
  priceDate: Date | null;
  priceSource: "netvalue" | "market" | "none";
  stale: boolean;
}

export function resolvePrice(input: PriceResolveInput): PriceResolution {
  const { latestNv, latestPrice } = input;

  if (latestNv) {
    return {
      price: toNum(latestNv.netValue),
      priceDate: latestNv.valueDate,
      priceSource: "netvalue",
      stale: latestNv.source === "manual",
    };
  }
  if (latestPrice) {
    return {
      price: toNum(latestPrice.price),
      priceDate: latestPrice.priceDate,
      priceSource: "market",
      stale: false,
    };
  }
  return { price: null, priceDate: null, priceSource: "none", stale: true };
}

export interface NavPoint {
  netValue: string;
  valueDate: string; // ISO 字符串
}

export interface PeriodReturns {
  m1: number | null;
  m3: number | null;
  y1: number | null;
  ytd: number | null;
}

// 周期收益率（仿 fundtool mock_data 的推导口径）
// 以数据末点为基准，按自然日截断（21/91/365 天）；YTD 取当年首个点为基准
// ret = (latest / firstInRange - 1) * 100，保留 2 位小数；区间内无点返回 null
export function periodReturns(history: NavPoint[]): PeriodReturns {
  if (history.length === 0) return { m1: null, m3: null, y1: null, ytd: null };

  // 升序排列
  const sorted = [...history].sort((a, b) => new Date(a.valueDate).getTime() - new Date(b.valueDate).getTime());
  const latest = Number(sorted[sorted.length - 1].netValue);
  if (!latest || latest <= 0) return { m1: null, m3: null, y1: null, ytd: null };

  const end = new Date(sorted[sorted.length - 1].valueDate);
  const dayMs = 86400000;

  function calc(days: number): number | null {
    const start = new Date(end.getTime() - days * dayMs);
    // 区间内最早的点作为基准
    const inRange = sorted.find((p) => new Date(p.valueDate).getTime() >= start.getTime());
    if (!inRange) return null;
    const base = Number(inRange.netValue);
    if (!base || base <= 0) return null;
    return Math.round((latest / base - 1) * 10000) / 100;
  }

  // YTD：当年 1 月 1 日（本地）起的第一个点
  const ytdStart = new Date(end.getFullYear(), 0, 1);
  const ytdBase = sorted.find((p) => new Date(p.valueDate).getTime() >= ytdStart.getTime());
  const ytd =
    ytdBase && Number(ytdBase.netValue) > 0
      ? Math.round((latest / Number(ytdBase.netValue) - 1) * 10000) / 100
      : null;

  return { m1: calc(30), m3: calc(91), y1: calc(365), ytd };
}

// 归一化序列（仿 fundtool _nav_series：首点=100，2 位小数）
export function normalizedSeries(history: NavPoint[]): { date: string; nav: number; normalized: number | null }[] {
  const sorted = [...history].sort((a, b) => new Date(a.valueDate).getTime() - new Date(b.valueDate).getTime());
  if (sorted.length === 0) return [];
  const base = Number(sorted[0].netValue);
  return sorted.map((p) => {
    const nav = Number(p.netValue);
    return {
      date: p.valueDate.slice(0, 10),
      nav,
      normalized: base > 0 ? Math.round((nav / base) * 10000) / 100 : null,
    };
  });
}
