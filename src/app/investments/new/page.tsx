"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import PageHeader from "@/components/PageHeader";

type EntryMode = "quantity" | "market";
type PnlKind = "pct" | "amount";

interface FundSuggestion {
  code: string;
  name: string;
  type: string;
  nav: number | null;
  navDate: string;
}

function FundSuggestList({
  suggestions,
  activeIdx,
  onHover,
  onPick,
}: {
  suggestions: FundSuggestion[];
  activeIdx: number;
  onHover: (i: number) => void;
  onPick: (s: FundSuggestion) => void;
}) {
  return (
    <ul className="absolute z-20 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-72 overflow-auto">
      {suggestions.map((s, i) => (
        <li
          key={s.code}
          onMouseDown={(e) => {
            e.preventDefault();
            onPick(s);
          }}
          onMouseEnter={() => onHover(i)}
          className={`px-3 py-2 text-sm cursor-pointer flex justify-between items-center gap-2 ${
            i === activeIdx ? "bg-blue-50" : "hover:bg-gray-50"
          }`}
        >
          <span className="truncate">
            <span className="font-mono text-gray-500 mr-2">{s.code}</span>
            {s.name}
          </span>
          {s.nav != null && (
            <span className="text-xs text-gray-400 shrink-0">
              净值 {s.nav.toFixed(4)}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

export default function NewInvestmentPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState("fund");
  const [assetClass, setAssetClass] = useState("权益");
  // 录入方式（仿 fundtool 双模式）
  const [mode, setMode] = useState<EntryMode>("quantity");
  const [quantity, setQuantity] = useState("");
  const [costPrice, setCostPrice] = useState("");
  const [marketValue, setMarketValue] = useState("");
  const [pnlKind, setPnlKind] = useState<PnlKind>("pct");
  const [pnlValue, setPnlValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // 基金搜索自动填充（仿 fundtool：代码/名称子串匹配，最多 10 条）
  const [suggestions, setSuggestions] = useState<FundSuggestion[]>([]);
  const [showSuggest, setShowSuggest] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  // 下拉跟随当前触发搜索的输入框（代码框或名称框）
  const [searchSource, setSearchSource] = useState<"code" | "name">("code");
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suggestRef = useRef<HTMLDivElement>(null);

  const marketDisabled = type !== "fund";
  const effectiveMode: EntryMode = marketDisabled ? "quantity" : mode;
  // 自动填充仅对公募基金有意义（搜索源为基金名录）
  const searchEnabled = type === "fund";

  async function doSearch(kw: string) {
    if (!searchEnabled || !kw || !kw.trim()) {
      setSuggestions([]);
      setShowSuggest(false);
      return;
    }
    try {
      const res = await fetch(`/api/investments/search?kw=${encodeURIComponent(kw.trim())}`);
      if (!res.ok) return;
      const data = await res.json();
      setSuggestions(data.results || []);
      setActiveIdx(-1);
      setShowSuggest(true);
    } catch {
      // 搜索服务不可用不阻塞录入
    }
  }

  // 300ms 防抖；下拉定位到触发搜索的输入框
  function triggerSearch(kw: string, source: "code" | "name") {
    setSearchSource(source);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => doSearch(kw), 300);
  }

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (suggestRef.current && !suggestRef.current.contains(e.target as Node)) {
        setShowSuggest(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  function applySuggestion(r: FundSuggestion) {
    setCode(r.code);
    setName(r.name);
    if (type !== "fund") setType("fund");
    setShowSuggest(false);
    setSuggestions([]);
  }

  function handleKeyNav(e: React.KeyboardEvent) {
    if (!showSuggest || suggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const pick = activeIdx >= 0 ? suggestions[activeIdx] : suggestions[0];
      if (pick) applySuggestion(pick);
    } else if (e.key === "Escape") {
      setShowSuggest(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const base = { code, name, type, assetClass };
    let payload: Record<string, unknown>;
    if (effectiveMode === "market") {
      payload = {
        ...base,
        mode: "market",
        marketValue: parseFloat(marketValue),
        ...(pnlKind === "pct"
          ? { pnlPct: parseFloat(pnlValue) }
          : { pnlAmount: parseFloat(pnlValue) }),
      };
    } else {
      payload = {
        ...base,
        mode: "quantity",
        quantity: parseFloat(quantity),
        costPrice: parseFloat(costPrice),
      };
    }

    const res = await fetch("/api/investments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setLoading(false);
    if (res.ok) {
      router.push("/investments");
    } else {
      const data = await res.json();
      setError(data.error || "创建失败");
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <PageHeader title="新增投资标的" backHref="/investments" />

      <form onSubmit={handleSubmit} className="p-4 space-y-4">
        <div ref={suggestRef}>
          <div className="relative">
            <label className="block text-sm font-medium mb-1">标的代码</label>
            <input
              type="text"
              value={code}
              onChange={(e) => {
                const v = e.target.value;
                setCode(v);
                triggerSearch(v, "code");
              }}
              onKeyDown={handleKeyNav}
              className="w-full rounded-lg border border-gray-300 px-3 py-2"
              placeholder="输入代码或名称自动匹配（如：519674 / 白酒）"
              required
            />
            {searchSource === "code" && showSuggest && suggestions.length > 0 && (
              <FundSuggestList
                suggestions={suggestions}
                activeIdx={activeIdx}
                onHover={setActiveIdx}
                onPick={applySuggestion}
              />
            )}
          </div>

          <div className="relative">
            <label className="block text-sm font-medium mb-1">名称</label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                const v = e.target.value;
                setName(v);
                triggerSearch(v, "name");
              }}
              onKeyDown={handleKeyNav}
              className="w-full rounded-lg border border-gray-300 px-3 py-2"
              placeholder="如：华夏成长混合（代码/名称均可触发自动填充）"
              required
            />
            {searchSource === "name" && showSuggest && suggestions.length > 0 && (
              <FundSuggestList
                suggestions={suggestions}
                activeIdx={activeIdx}
                onHover={setActiveIdx}
                onPick={applySuggestion}
              />
            )}
          </div>
          {searchEnabled && (
            <div className="text-xs text-gray-400 mt-1">
              输入 6 位代码或基金名称关键字，自动匹配并填充名称与类型
            </div>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">类型</label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2"
          >
            <option value="fund">公募基金</option>
            <option value="gold">黄金</option>
            <option value="bond">债券</option>
            <option value="bank理财">银行理财</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">资产配置大类</label>
          <select
            value={assetClass}
            onChange={(e) => setAssetClass(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2"
          >
            <option value="权益">权益</option>
            <option value="固收">固收</option>
            <option value="黄金">黄金</option>
            <option value="现金">现金</option>
            <option value="其他">其他</option>
          </select>
        </div>

        {/* 录入方式切换（仿 fundtool） */}
        <div>
          <label className="block text-sm font-medium mb-1">录入方式</label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMode("quantity")}
              className={`flex-1 rounded-lg border px-3 py-2 text-sm ${
                effectiveMode === "quantity"
                  ? "border-blue-600 bg-blue-50 text-blue-700"
                  : "border-gray-300 bg-white text-gray-600"
              }`}
            >
              份额 + 成本价
            </button>
            <button
              type="button"
              disabled={marketDisabled}
              onClick={() => setMode("market")}
              className={`flex-1 rounded-lg border px-3 py-2 text-sm disabled:opacity-40 ${
                effectiveMode === "market"
                  ? "border-blue-600 bg-blue-50 text-blue-700"
                  : "border-gray-300 bg-white text-gray-600"
              }`}
            >
              市值 + 盈亏
            </button>
          </div>
          {marketDisabled && (
            <div className="text-xs text-gray-400 mt-1">
              「市值+盈亏」方式需要实时净值反推，仅公募基金支持
            </div>
          )}
          {effectiveMode === "market" && (
            <div className="text-xs text-gray-400 mt-1">
              将按该基金最新净值自动反推份额与成本价
            </div>
          )}
        </div>

        {effectiveMode === "quantity" ? (
          <>
            <div>
              <label className="block text-sm font-medium mb-1">持仓数量（份额）</label>
              <input
                type="number"
                inputMode="decimal"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
                placeholder="如：1000"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">成本单价</label>
              <input
                type="number"
                inputMode="decimal"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
                placeholder="如：1.5"
                required
              />
            </div>
          </>
        ) : (
          <>
            <div>
              <label className="block text-sm font-medium mb-1">当前市值（元）</label>
              <input
                type="number"
                inputMode="decimal"
                value={marketValue}
                onChange={(e) => setMarketValue(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
                placeholder="如：10000"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">持有盈亏</label>
              <div className="flex gap-2 mb-2">
                <button
                  type="button"
                  onClick={() => setPnlKind("pct")}
                  className={`px-3 py-1 rounded-full border text-xs ${
                    pnlKind === "pct"
                      ? "border-blue-600 bg-blue-50 text-blue-700"
                      : "border-gray-300 bg-white text-gray-600"
                  }`}
                >
                  盈亏率 %
                </button>
                <button
                  type="button"
                  onClick={() => setPnlKind("amount")}
                  className={`px-3 py-1 rounded-full border text-xs ${
                    pnlKind === "amount"
                      ? "border-blue-600 bg-blue-50 text-blue-700"
                      : "border-gray-300 bg-white text-gray-600"
                  }`}
                >
                  盈亏额（元）
                </button>
              </div>
              <input
                type="number"
                inputMode="decimal"
                value={pnlValue}
                onChange={(e) => setPnlValue(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
                placeholder={pnlKind === "pct" ? "如：12.5 或 -3.2" : "如：1250 或 -320"}
                required
              />
              {pnlKind === "pct" && (
                <div className="text-xs text-gray-400 mt-1">盈亏率需大于 -100%</div>
              )}
            </div>
          </>
        )}

        {error && (
          <div className="text-sm text-red-600 bg-red-50 rounded-lg p-3">{error}</div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-blue-600 text-white rounded-lg py-3 font-medium"
        >
          {loading ? "保存中..." : "保存"}
        </button>
      </form>
    </div>
  );
}
