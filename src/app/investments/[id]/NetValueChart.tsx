"use client";

// 净值曲线（仿 fundtool chart.js：range 分段 + 归一化开关本地重绘 + hover tooltip）
// 本组件在客户端渲染，echarts 仅在此文件引用；使用方需 next/dynamic({ ssr: false }) 包裹
import { useEffect, useMemo, useRef, useState } from "react";
import * as echarts from "echarts";

export interface SeriesPoint {
  date: string; // YYYY-MM-DD
  nav: number;
  normalized: number | null;
}

const RANGES = [
  { key: "1m", label: "1月", days: 30 },
  { key: "3m", label: "3月", days: 91 },
  { key: "6m", label: "6月", days: 182 },
  { key: "1y", label: "1年", days: 365 },
  { key: "all", label: "全部", days: 0 },
] as const;

export default function NetValueChart({ series }: { series: SeriesPoint[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  // 仅首次渲染启用入场动画；range/归一化切换属于「换一批数据」，
  // 禁用动画避免新出现的左侧数据段滑入、整线右移的怪异过渡
  const firstRenderRef = useRef(true);
  const [range, setRange] = useState<string>("all");
  const [normalized, setNormalized] = useState(false);

  // 按 range 本地截断（以数据末点为基准，自然日）
  const visible = useMemo(() => {
    if (series.length === 0) return [];
    const r = RANGES.find((x) => x.key === range)!;
    if (r.days === 0) return series;
    const end = new Date(series[series.length - 1].date).getTime();
    const start = end - r.days * 86400000;
    return series.filter((p) => new Date(p.date).getTime() >= start);
  }, [series, range]);

  useEffect(() => {
    if (!containerRef.current) return;
    if (!chartRef.current) {
      chartRef.current = echarts.init(containerRef.current);
    }
    const chart = chartRef.current;
    if (visible.length < 2) {
      chart.clear();
      return;
    }
    const data = visible.map((p) => [p.date, normalized ? p.normalized ?? p.nav : p.nav]);
    chart.setOption({
      animation: firstRenderRef.current,
      animationDuration: 400,
      grid: { left: 48, right: 12, top: 16, bottom: 28 },
      tooltip: {
        trigger: "axis",
        formatter: (params: unknown) => {
          const p = Array.isArray(params) ? params[0] : params;
          const item = p as { name?: string; value?: unknown } | undefined;
          const raw = item?.value;
          const date = Array.isArray(raw) ? String((raw as unknown[])[0]) : String(item?.name ?? "");
          const val = Array.isArray(raw) ? (raw as unknown[])[1] : raw;
          return `${date}<br/>净值 ${typeof val === "number" ? val.toFixed(4) : val}`;
        },
      },
      xAxis: {
        type: "category",
        data: visible.map((p) => p.date),
        boundaryGap: false,
        axisLabel: { fontSize: 10, color: "#9CA3AF", hideOverlap: true },
        axisLine: { lineStyle: { color: "#E5E7EB" } },
      },
      yAxis: {
        type: "value",
        scale: true,
        axisLabel: { fontSize: 10, color: "#9CA3AF" },
        splitLine: { lineStyle: { color: "#F3F4F6" } },
      },
      series: [
        {
          type: "line",
          data,
          showSymbol: false,
          smooth: false,
          lineStyle: { width: 2, color: "#2563EB" },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: "rgba(37, 99, 235, 0.18)" },
              { offset: 1, color: "rgba(37, 99, 235, 0.01)" },
            ]),
          },
        },
      ],
    });
    firstRenderRef.current = false;
    return () => {
      // 组件卸载时销毁；range/normalized 变化时仅 setOption（useEffect 重跑）
      // 这里不销毁，避免频繁重建；由 unmount 清理
    };
  }, [visible, normalized]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onResize = () => chartRef.current?.resize();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      chartRef.current?.dispose();
      chartRef.current = null;
    };
  }, []);

  if (series.length < 2) {
    return (
      <div className="bg-white rounded-xl p-4 shadow-sm">
        <div className="font-medium mb-2">净值曲线</div>
        <div className="text-center text-gray-400 py-6 text-sm">
          净值数据不足，绘制曲线至少需要 2 条记录
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl p-4 shadow-sm">
      <div className="flex items-center justify-between mb-2">
        <div className="font-medium">净值曲线</div>
        <label className="flex items-center gap-1 text-xs text-gray-500 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={normalized}
            onChange={(e) => setNormalized(e.target.checked)}
            className="accent-blue-600"
          />
          归一化(100)
        </label>
      </div>
      <div className="flex gap-1 mb-2">
        {RANGES.map((r) => (
          <button
            key={r.key}
            onClick={() => setRange(r.key)}
            className={`px-3 py-1 rounded-full text-xs border ${
              range === r.key
                ? "bg-blue-600 text-white border-blue-600"
                : "bg-white text-gray-600 border-gray-200"
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>
      <div ref={containerRef} className="w-full" style={{ height: 220 }} />
      {visible.length < 2 && (
        <div className="text-center text-gray-400 py-6 text-sm">该区间内数据不足</div>
      )}
    </div>
  );
}
