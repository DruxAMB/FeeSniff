// Snapshot all $SNIFF holders on Base by replaying Transfer events.
// Usage: npx tsx scripts/snapshot-sniff.ts
import { ethers } from "ethers";
import * as fs from "fs";

const TOKEN = "0x1e59A76e58E07e988d97aa7d89Eb15dc4BF18b07"; // $SNIFF on Base
const RPC = process.env.BASE_RPC || "https://base.publicnode.com";
const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const ZERO = "0x0000000000000000000000000000000000000000";

const provider = new ethers.JsonRpcProvider(RPC);

// Scan until the earliest Transfer events are found, then confirm the first is a mint
// (from 0x0). If it isn't, the bound started after deploy - extend lower and rescan.
async function scanFromGenesis(toBlock: number): Promise<{ logs: ethers.Log[]; deployBlock: number }> {
  let bound = 30_000_000;
  for (let round = 0; round < 4; round++) {
    const logs = await scanTransfers(bound, toBlock);
    if (logs.length === 0) {
      bound = Math.max(0, bound - 15_000_000);
      console.log(`no transfers from ${bound + 15_000_000}+, extending bound to ${bound}`);
      continue;
    }
    const first = logs[0];
    const from = ethers.getAddress("0x" + first.topics[1].slice(26));
    if (from === ZERO) return { logs, deployBlock: first.blockNumber };
    bound = Math.max(0, first.blockNumber - 1_000_000);
    console.log(`first event at ${first.blockNumber} is not a mint - rescanning from ${bound}`);
  }
  throw new Error("could not find deploy block");
}

async function scanTransfers(fromBlock: number, toBlock: number): Promise<ethers.Log[]> {
  const out: ethers.Log[] = [];
  let chunk = 2_000_000;
  let from = fromBlock;
  while (from <= toBlock) {
    const to = Math.min(from + chunk - 1, toBlock);
    let ok = false;
    for (let attempt = 0; attempt < 4 && !ok; attempt++) {
      try {
        const logs = await provider.getLogs({ address: TOKEN, topics: [TRANSFER_TOPIC], fromBlock: from, toBlock: to });
        out.push(...logs);
        ok = true;
      } catch (e: any) {
        const msg = String(e?.shortMessage || e?.message || "");
        if (msg.includes("limit") || msg.includes("range") || msg.includes("exceed") || msg.includes("10000") || msg.includes("too many")) {
          chunk = Math.max(50_000, Math.floor(chunk / 2));
          const nt = Math.min(from + chunk - 1, toBlock);
          console.log(`chunk too big, retry ${from}-${nt} (size ${chunk})`);
          // retry same `from` with smaller chunk - do NOT advance
          continue;
        }
        await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
      }
    }
    if (!ok) console.error(`FAILED chunk ${from}-${to}`);
    from = to + 1;
  }
  return out;
}

async function main() {
  const token = new ethers.Contract(TOKEN, [
    "function decimals() view returns (uint8)",
    "function symbol() view returns (string)",
    "function name() view returns (string)",
    "function totalSupply() view returns (uint256)",
  ], provider);

  const [decimals, symbol, name, totalSupply, currentBlock] = await Promise.all([
    token.decimals(), token.symbol(), token.name(), token.totalSupply(), provider.getBlockNumber(),
  ]);
  console.log(`${name} (${symbol}) decimals=${decimals} supply=${ethers.formatUnits(totalSupply, decimals)}`);
  console.log(`current block: ${currentBlock}`);

  console.log("scanning Transfer events...");
  const { logs, deployBlock } = await scanFromGenesis(currentBlock);
  console.log(`deploy block: ${deployBlock}, transfer events: ${logs.length}`);

  // Replay balances
  const balances = new Map<string, bigint>();
  for (const l of logs) {
    const from = ethers.getAddress("0x" + l.topics[1].slice(26));
    const to = ethers.getAddress("0x" + l.topics[2].slice(26));
    const value = BigInt(l.data);
    if (from !== ZERO) balances.set(from, (balances.get(from) ?? 0n) - value);
    if (to !== ZERO) balances.set(to, (balances.get(to) ?? 0n) + value);
  }

  // Filter zero/negative (negatives shouldn't exist; guard anyway)
  const holders = [...balances.entries()].filter(([, v]) => v > 0n);
  holders.sort((a, b) => (b[1] > a[1] ? 1 : b[1] < a[1] ? -1 : 0));

  // Mark contracts (LPs, lockers, dead, etc.)
  console.log(`checking ${holders.length} addresses for contract code...`);
  const isContract = new Map<string, boolean>();
  const BATCH = 20;
  for (let i = 0; i < holders.length; i += BATCH) {
    const res = await Promise.allSettled(holders.slice(i, i + BATCH).map(([a]) => provider.getCode(a)));
    res.forEach((r, j) => {
      const addr = holders[i + j][0];
      isContract.set(addr, r.status === "fulfilled" && r.value !== "0x");
    });
  }

  const block = await provider.getBlock(currentBlock);
  const meta = {
    token: TOKEN,
    symbol,
    decimals: Number(decimals),
    totalSupply: ethers.formatUnits(totalSupply, decimals),
    snapshotBlock: currentBlock,
    snapshotTime: new Date((block?.timestamp ?? 0) * 1000).toISOString(),
    deployBlock,
    transferEvents: logs.length,
    holderCount: holders.length,
  };

  const rows = holders.map(([addr, bal], i) => ({
    rank: i + 1,
    address: addr,
    balance: ethers.formatUnits(bal, decimals),
    balanceRaw: bal.toString(),
    isContract: isContract.get(addr) ?? false,
    percent: (Number(bal) / Number(totalSupply) * 100).toFixed(4),
  }));

  fs.writeFileSync("sniff-holders.json", JSON.stringify({ meta, holders: rows }, null, 2));
  const csv = ["rank,address,balance,balanceRaw,isContract,percent",
    ...rows.map((r) => `${r.rank},${r.address},${r.balance},${r.balanceRaw},${r.isContract},${r.percent}`)].join("\n");
  fs.writeFileSync("sniff-holders.csv", csv);

  const contracts = rows.filter((r) => r.isContract);
  const contractBal = contracts.reduce((a, r) => a + BigInt(r.balanceRaw), 0n);
  console.log("\n=== SUMMARY ===");
  console.log(JSON.stringify(meta, null, 2));
  console.log(`contract addresses: ${contracts.length} holding ${ethers.formatUnits(contractBal, decimals)} ${symbol}`);
  console.log("top 10:");
  for (const r of rows.slice(0, 10)) {
    console.log(` ${r.rank}. ${r.address}  ${r.balance} ${r.isContract ? "[contract]" : ""} (${r.percent}%)`);
  }
  console.log("\nwrote sniff-holders.json + sniff-holders.csv");
}

main().catch((e) => { console.error("FATAL", e); process.exit(1); });
