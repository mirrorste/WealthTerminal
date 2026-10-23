#!/usr/bin/env python3
"""AKShare 基金历史净值脚本：成立来全量单位净值（升序），输出 JSON。"""
import json
import sys

try:
    import akshare as ak
except ImportError:
    print(json.dumps({"error": "akshare not installed"}))
    sys.exit(0)


def main():
    if len(sys.argv) < 2:
        print(json.dumps({"error": "no code provided"}))
        return
    code = sys.argv[1]
    try:
        df = ak.fund_open_fund_info_em(symbol=code, indicator="单位净值走势")
        if df is None or df.empty:
            print(json.dumps({"error": f"基金 {code} 未查询到净值数据（代码可能不存在）"}))
            return
        date_col = "净值日期" if "净值日期" in df.columns else "日期"
        rows = []
        for _, r in df.iterrows():
            try:
                d = str(r[date_col])[:10]
                v = float(r["单位净值"])
            except (TypeError, ValueError):
                continue
            if v > 0:
                rows.append({"date": d, "nav": v})
        rows.sort(key=lambda x: x["date"])
        print(json.dumps({"points": rows}))
    except Exception as e:
        print(json.dumps({"error": f"{type(e).__name__}: {e}"}))


if __name__ == "__main__":
    main()
