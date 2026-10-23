#!/usr/bin/env python3
"""AKShare fetch script for market prices. Supports fund/gold/bond types."""
import json
import sys

try:
    import akshare as ak
except ImportError:
    print(json.dumps({"error": "akshare not installed", "prices": []}))
    sys.exit(0)

def fetch_fund_net_value(code: str):
    """Fetch fund net value via AKShare."""
    try:
        df = ak.fund_open_fund_info_em(symbol=code, indicator="单位净值走势")
        if df is None or df.empty:
            return None
        latest = df.iloc[-1]
        return {
            "code": code,
            "name": code,
            "price": float(latest["单位净值"]),
            "priceDate": str(latest["净值日期"]),
        }
    except Exception as e:
        return {"code": code, "error": str(e)}

def fetch_gold_price(code: str):
    """Fetch gold price via AKShare (SPDR Gold Trust as proxy)."""
    try:
        # Use spot gold CNY as proxy for gold assets
        df = ak.spot_goods(symbol="黄金")
        if df is None or df.empty:
            return None
        latest = df.iloc[-1]
        return {
            "code": code,
            "name": code,
            "price": float(latest["最新价"]),
            "priceDate": str(latest["日期"]) if "日期" in latest else latest.name,
        }
    except Exception as e:
        return {"code": code, "error": str(e)}

def fetch_bond_price(code: str):
    """Fetch bond/net value for bank wealth products via AKShare."""
    try:
        # Try to fetch as fund first (many bank wealth products use fund-like codes)
        df = ak.fund_open_fund_info_em(symbol=code, indicator="单位净值走势")
        if df is not None and not df.empty:
            latest = df.iloc[-1]
            return {
                "code": code,
                "name": code,
                "price": float(latest["单位净值"]),
                "priceDate": str(latest["净值日期"]),
            }
        return None
    except Exception as e:
        return {"code": code, "error": str(e)}

def main():
    if len(sys.argv) < 2:
        print(json.dumps({"error": "No codes provided", "prices": []}))
        return

    try:
        payload = json.loads(sys.argv[1])
        if isinstance(payload, list):
            # Old format: just codes list
            codes = payload
            type_map = {}
        elif isinstance(payload, dict):
            codes = payload.get("codes", [])
            type_map = payload.get("types", {})
        else:
            codes = []
            type_map = {}
    except json.JSONDecodeError:
        print(json.dumps({"error": "Invalid JSON input", "prices": []}))
        return

    prices = []
    errors = []
    for code in codes:
        item_type = type_map.get(code, "fund")
        if item_type == "fund":
            result = fetch_fund_net_value(code)
        elif item_type == "gold":
            result = fetch_gold_price(code)
        elif item_type in ("bond", "bank理财"):
            result = fetch_bond_price(code)
        else:
            errors.append(f"{code}: unsupported type '{item_type}'")
            continue

        if result is None:
            errors.append(f"{code}: no data")
        elif "error" in result:
            errors.append(f"{code}: {result['error']}")
        else:
            prices.append(result)

    print(json.dumps({"prices": prices, "errors": errors}))

if __name__ == "__main__":
    main()
