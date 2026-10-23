import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

// 基金代码/名称搜索（东财 FundSearchAPI，毫秒级，含最新净值）
// 用于新增标的时的自动填充
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const kw = (new URL(req.url).searchParams.get("kw") || "").trim();
  if (!kw) {
    return NextResponse.json({ results: [] });
  }

  try {
    const res = await fetch(
      `http://fundsuggest.eastmoney.com/FundSearch/api/FundSearchAPI.ashx?m=1&key=${encodeURIComponent(kw)}`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (!res.ok) return NextResponse.json({ results: [], error: `HTTP ${res.status}` });
    const json = await res.json();
    const datas: any[] = json?.Datas || [];
    const results = datas
      .filter((d) => d && d.CODE && d.NAME)
      .slice(0, 10)
      .map((d) => ({
        code: String(d.CODE),
        name: String(d.NAME),
        type: d.FundBaseInfo?.FTYPE || "",
        nav: d.FundBaseInfo?.DWJZ != null ? Number(d.FundBaseInfo.DWJZ) : null,
        navDate: d.FundBaseInfo?.FSRQ || "",
      }));
    return NextResponse.json({ results });
  } catch (e: any) {
    return NextResponse.json({ results: [], error: e?.message || "搜索服务暂不可用" });
  }
}
