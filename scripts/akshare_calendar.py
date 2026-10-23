#!/usr/bin/env python3
"""Check if today is a trading day using AKShare."""
import json
import sys
from datetime import datetime

try:
    import akshare as ak
except ImportError:
    # P2-4 修复：AKShare 不可用时保守处理（默认非交易日，跳过同步）
    print(json.dumps({
        "is_trading_day": False,
        "date": datetime.now().strftime("%Y-%m-%d"),
        "reason": "akshare not installed"
    }))
    sys.exit(0)

def main():
    today = datetime.now().strftime("%Y-%m-%d")
    try:
        df = ak.tool_trade_date_hist_sina()
        trade_dates = set(str(d).replace("-", "").replace("/", "") for d in df["trade_date"].values)
        today_compact = today.replace("-", "")
        is_trading = today_compact in trade_dates
        print(json.dumps({"is_trading_day": is_trading, "date": today}))
    except Exception as e:
        # P2-4 修复：交易日历判定失败时保守处理（默认非交易日）
        print(json.dumps({
            "is_trading_day": False,
            "date": today,
            "reason": str(e)
        }))

if __name__ == "__main__":
    main()
