// Build the merkle tree + per-wallet proofs for the Robinhood $SNIFF airdrop.
// Reads sniff-airdrop-tiers.json (from build-airdrop-tiers.py) and a pool size.
//
// Usage: AIRDROP_POOL=50000000 npx tsx scripts/build-merkle.ts
//   (AIRDROP_POOL = whole-token amount you deposit into the claim contract)
//
// Writes public/airdrop-merkle.json (served to the claim UI) and prints the
// merkle root to pass to the SniffAirdropClaim constructor.
import { ethers } from "ethers";
import * as fs from "fs";

const POOL_TOKENS = process.env.AIRDROP_POOL;
if (!POOL_TOKENS) {
  console.error("set AIRDROP_POOL=<whole-token amount>");
  process.exit(1);
}
const pool = ethers.parseUnits(POOL_TOKENS, 18);
const DECIMALS = 18;

type TierWallet = { rank: number; address: string; weight: number };
const tiers = JSON.parse(fs.readFileSync("sniff-airdrop-tiers.json", "utf-8"));
const totalWeight: number = tiers.meta.totalWeight;
const wallets: TierWallet[] = tiers.wallets;

// Per-wallet allocation: floor(pool * weight / totalWeight)
const leaves = wallets.map((w, i) => {
  const amount = (pool * BigInt(Math.round(w.weight * 1e6))) / BigInt(Math.round(totalWeight * 1e6));
  return { index: i, account: ethers.getAddress(w.address), amount };
});

// OZ-style double-hashed leaf: keccak256(bytes.concat(keccak256(abi.encode(index, account, amount))))
function leafHash(index: number, account: string, amount: bigint): string {
  const encoded = ethers.AbiCoder.defaultAbiCoder().encode(
    ["uint256", "address", "uint256"],
    [index, account, amount]
  );
  return ethers.keccak256(ethers.concat([ethers.keccak256(encoded)]));
}

function hashPair(a: string, b: string): string {
  return a < b ? ethers.keccak256(ethers.concat([a, b])) : ethers.keccak256(ethers.concat([b, a]));
}

// Build tree layers (duplicate last node if odd count)
let layer = leaves.map((l) => leafHash(l.index, l.account, l.amount));
const layers: string[][] = [layer];
while (layer.length > 1) {
  const next: string[] = [];
  for (let i = 0; i < layer.length; i += 2) {
    next.push(i + 1 < layer.length ? hashPair(layer[i], layer[i + 1]) : layer[i]);
  }
  layer = next;
  layers.push(layer);
}
const root = layer[0];

// Proof per leaf: siblings up the tree
function proofFor(leafIndex: number): string[] {
  const proof: string[] = [];
  let idx = leafIndex;
  for (let l = 0; l < layers.length - 1; l++) {
    const lvl = layers[l];
    const sib = idx % 2 === 0 ? idx + 1 : idx - 1;
    if (sib < lvl.length) proof.push(lvl[sib]);
    idx = Math.floor(idx / 2);
  }
  return proof;
}

const claims: Record<string, unknown> = {};
for (const l of leaves) {
  claims[l.account] = {
    index: l.index,
    amount: l.amount.toString(),
    amountFormatted: ethers.formatUnits(l.amount, DECIMALS),
    proof: proofFor(l.index),
  };
}

const allocated = leaves.reduce((a, l) => a + l.amount, 0n);
const out = {
  meta: {
    root,
    pool: POOL_TOKENS,
    allocated: ethers.formatUnits(allocated, DECIMALS),
    dustReturnedToPool: ethers.formatUnits(pool - allocated, DECIMALS),
    wallets: leaves.length,
    generatedAt: new Date().toISOString(),
  },
  claims,
};

fs.mkdirSync("public", { recursive: true });
fs.writeFileSync("public/airdrop-merkle.json", JSON.stringify(out, null, 2));

console.log(`wallets: ${leaves.length}`);
console.log(`allocated: ${ethers.formatUnits(allocated, DECIMALS)} (dust ${ethers.formatUnits(pool - allocated, DECIMALS)} stays unclaimable, sweeps back)`);
console.log(`MERKLE ROOT: ${root}`);
console.log("wrote public/airdrop-merkle.json");
