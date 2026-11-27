# Snapshot all $SNIFF holders via Blockscout API (curl_cffi bypasses the CF block).
# Usage: BLOCKSCOUT_API_KEY=... python scripts/snapshot-sniff.py
import json, os, time, sys, csv
from curl_cffi import requests

TOKEN = "0x1e59A76e58E07e988d97aa7d89Eb15dc4BF18b07"
BASE = "https://base.blockscout.com/api/v2"
API_KEY = os.environ.get("BLOCKSCOUT_API_KEY", "")
HEADERS = {"Authorization": f"Bearer {API_KEY}"} if API_KEY else {}

def get(url, params=None, retries=5):
    for i in range(retries):
        try:
            r = requests.get(url, params=params, headers=HEADERS, impersonate="chrome", timeout=30)
            if r.status_code == 200:
                return r.json()
            print(f"  HTTP {r.status_code}, retry {i+1}", file=sys.stderr)
        except Exception as e:
            print(f"  {e}, retry {i+1}", file=sys.stderr)
        time.sleep(1.5 * (i + 1))
    raise RuntimeError(f"failed: {url}")

# Token metadata
tok = get(f"{BASE}/tokens/{TOKEN}")
name = tok.get("name"); symbol = tok.get("symbol"); decimals = int(tok.get("decimals") or 18)
total_supply = int(tok.get("total_supply") or 0)
print(f"{name} ({symbol}) decimals={decimals} supply={total_supply / 10**decimals:,.0f} holders_on_explorer={tok.get('holders_count')}")

# Paginate holders (Blockscout v2: next_page_params cursor)
holders = []
params = None
page = 0
while True:
    data = get(f"{BASE}/tokens/{TOKEN}/holders", params=params)
    items = data.get("items", [])
    for it in items:
        addr = it["address"]["hash"]
        holders.append({
            "address": addr,
            "balanceRaw": it.get("value") or it.get("token_balance") or "0",
            "isContract": bool(it["address"].get("is_contract")),
            "name": it["address"].get("name") or "",
        })
    page += 1
    if page % 10 == 0:
        print(f"  page {page}: {len(holders)} holders")
    npp = data.get("next_page_params")
    if not npp or not items:
        break
    params = npp
    time.sleep(0.25)

# Normalize + sort
def fmt(raw):
    try:
        return int(raw) / 10**decimals
    except Exception:
        return 0.0

for h in holders:
    h["balance"] = fmt(h["balanceRaw"])
    h["percent"] = round((int(h["balanceRaw"]) / total_supply * 100), 6) if total_supply else 0
holders.sort(key=lambda h: -int(h["balanceRaw"]))
for i, h in enumerate(holders):
    h["rank"] = i + 1

meta = {
    "token": TOKEN, "name": name, "symbol": symbol, "decimals": decimals,
    "totalSupply": total_supply / 10**decimals,
    "snapshotTime": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    "source": "base.blockscout.com",
    "holderCount": len(holders),
}

with open("sniff-holders.json", "w") as f:
    json.dump({"meta": meta, "holders": holders}, f, indent=2)
with open("sniff-holders.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["rank", "address", "balance", "balanceRaw", "isContract", "percent", "label"])
    for h in holders:
        w.writerow([h["rank"], h["address"], h["balance"], h["balanceRaw"], h["isContract"], h["percent"], h["name"]])

contracts = [h for h in holders if h["isContract"]]
contract_bal = sum(int(h["balanceRaw"]) for h in contracts)
print(f"\n=== {len(holders)} holders ===")
print(f"contracts: {len(contracts)} holding {contract_bal / 10**decimals:,.0f} {symbol}")
print("top 10:")
for h in holders[:10]:
    tag = f" [{h['name'] or 'contract'}]" if h["isContract"] else ""
    print(f" {h['rank']:>3}. {h['address']}  {h['balance']:>18,.2f} ({h['percent']}%){tag}")
print("\nwrote sniff-holders.json + sniff-holders.csv")
