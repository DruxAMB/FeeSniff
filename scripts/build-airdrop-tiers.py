# Build the tiered airdrop allocation list from the holder snapshot.
# Weights determine each wallet's share of the airdrop pool - set the pool at
# launch (it comes out of the initial pons buy) and amounts compute themselves:
#   per-wallet amount = pool * weight / total_weight
# Usage: python scripts/build-airdrop-tiers.py
import json, csv

TIERS = [
    (1, 10, 6.0),
    (11, 20, 4.0),
    (21, 30, 3.0),
    (31, 40, 2.0),
    (41, 50, 1.5),
    (51, 9999, 1.0),
]

# Wallets to exclude from eligibility (fill in before launch):
EXCLUDE = set()  # e.g. "0x7826..." if it's the team/deployer wallet

def tier_of(rank):
    for lo, hi, w in TIERS:
        if lo <= rank <= hi:
            return lo, hi, w
    return None

def main():
    d = json.load(open("sniff-holders.json"))
    eoas = [h for h in d["holders"] if not h["isContract"] and h["address"].lower() not in {e.lower() for e in EXCLUDE}]

    rows = []
    for i, h in enumerate(eoas):
        rank = i + 1
        lo, hi, w = tier_of(rank)
        label = f"{lo}-" + ("+" if hi == 9999 else str(hi))
        rows.append({
            "rank": rank, "address": h["address"], "baseBalance": h["balance"],
            "percent": h["percent"], "tier": label, "weight": w,
        })

    total_w = sum(r["weight"] for r in rows)
    for r in rows:
        r["poolSharePct"] = round(r["weight"] / total_w * 100, 4)

    out = {"meta": {
        "generatedFrom": "sniff-holders.json",
        "snapshotTime": d["meta"]["snapshotTime"],
        "eligibleWallets": len(rows),
        "totalWeight": total_w,
        "formula": f"per-wallet ponsSNIFF = airdropPool * weight / {total_w}",
        "tierWeights": [{"tier": f"{lo}-" + ("+" if hi == 9999 else str(hi)), "weightPerWallet": w} for lo, hi, w in TIERS],
        "excluded": sorted(EXCLUDE),
        "pool": "decided at launch - owner deposits whatever amount into the claim contract",
        "claimWindow": "9 weeks from deploy; unclaimed swept to faucet treasury",
        "note": "contracts excluded (can't self-serve a claim anyway); all EOAs eligible per owner decision",
    }, "wallets": rows}

    with open("sniff-airdrop-tiers.json", "w") as f:
        json.dump(out, f, indent=2)
    with open("sniff-airdrop-tiers.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["rank", "address", "baseSNIFF", "percent", "tier", "weight", "poolSharePct"])
        for r in rows:
            w.writerow([r["rank"], r["address"], r["baseBalance"], r["percent"], r["tier"], r["weight"], r["poolSharePct"]])

    print(f"eligible wallets: {len(rows)} | total weight: {total_w}")
    by_tier = {}
    for r in rows:
        by_tier.setdefault(r["tier"], []).append(r)
    for t, rs in by_tier.items():
        share = round(sum(r["weight"] for r in rs) / total_w * 100, 1)
        print(f"  tier {t:<6} {len(rs):>2} wallets x{rs[0]['weight']} = {share}% of pool")
    print("\nwrote sniff-airdrop-tiers.json + sniff-airdrop-tiers.csv")

if __name__ == "__main__":
    main()
