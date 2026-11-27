// Orynth launchpad support (Robinhood Chain).
//
// Stack: OrynthRobinhoodHookLauncher deploys the token + a single-sided
// Uniswap v4 pool (native ETH pair) on Orynth's own PoolManager, with LP
// locked via a per-launch feeLocker and swaps routed through OrynthEthFeeHook.
// The hook takes a fixed 2% fee in ETH on every swap, split 50/50 creator /
// platform. Creators claim their share directly from the hook via
// claimCreator(poolId).
//
// Detection: the token appears as currency1 of a PoolManager Initialize event
// whose hooks address is an Orynth fee hook AND whose poolId is registered
// (poolCreator != 0). Multiple Initialize events can exist for a token
// (relaunches / stray pools) - only launcher-registered pools count.
//
// Creator earnings:
//   unclaimed = hook.creatorEthAccrued(poolId)
//   claimed   = sum of CreatorClaimed(poolId) events (amount is the only
//               non-indexed field, so data is the raw uint256)
import { ethers } from "ethers";
import { ChainConfig, FeeIncome, FeeTransaction } from "./types";
import { scanLogsChunked, blockTimestamps } from "./pons";

const POOL_MANAGER = "0x8366a39CC670B4001A1121B8F6A443A643e40951";
const ORYNTH_FEE_HOOKS = ["0x953391a2DDf7E8437FeB878FDF2C6f325Fbf00cc"].map((a) => a.toLowerCase());

const INIT_TOPIC = ethers.id("Initialize(bytes32,address,address,uint24,int24,address,uint160,int24)");
const CLAIMED_TOPIC = ethers.id("CreatorClaimed(bytes32,address,uint256)");

const HOOK_ABI = [
  "function creatorEthAccrued(bytes32) view returns (uint256)",
  "function poolCreator(bytes32) view returns (address)",
];

export interface OrynthLaunch {
  poolId: string;
  feeRecipient: string; // registered pool creator (the claim wallet)
  hook: string;
}

export async function detectOrynthLaunch(tokenAddress: string, chain: ChainConfig): Promise<OrynthLaunch | null> {
  const provider = new ethers.JsonRpcProvider(chain.rpcUrl);
  const currentBlock = await provider.getBlockNumber();
  const tokenTopic = ethers.zeroPadValue(tokenAddress, 32);

  const logs = await scanLogsChunked(
    provider,
    { address: POOL_MANAGER, topics: [INIT_TOPIC, null, null, tokenTopic] },
    1,
    currentBlock
  );
  if (!logs.length) return null;

  const hook = new ethers.Contract(ORYNTH_FEE_HOOKS[0], HOOK_ABI, provider);
  for (const log of logs) {
    const hooks = ethers.getAddress("0x" + log.data.slice(154, 194)).toLowerCase(); // 3rd data field (address = last 20 bytes)
    if (!ORYNTH_FEE_HOOKS.includes(hooks)) continue;
    const poolId = log.topics[1];
    const creator = await hook.poolCreator(poolId).catch(() => ethers.ZeroAddress);
    if (creator !== ethers.ZeroAddress) {
      return { poolId, feeRecipient: creator, hook: ORYNTH_FEE_HOOKS[0] };
    }
  }
  return null;
}

export async function getOrynthFeeIncome(
  launch: OrynthLaunch,
  tokenAddress: string,
  chain: ChainConfig,
  ethPrice: number | null
): Promise<FeeIncome> {
  const provider = new ethers.JsonRpcProvider(chain.rpcUrl);
  const hook = new ethers.Contract(launch.hook, HOOK_ABI, provider);
  const currentBlock = await provider.getBlockNumber();
  const toUsd = (eth: bigint) => (ethPrice ? `$${(Number(ethers.formatEther(eth)) * ethPrice).toFixed(2)}` : null);

  const [unclaimed, claimLogs] = await Promise.all([
    hook.creatorEthAccrued(launch.poolId).catch(() => 0n),
    scanLogsChunked(provider, { address: launch.hook, topics: [CLAIMED_TOPIC, launch.poolId] }, 1, currentBlock),
  ]);

  let claimed = 0n;
  for (const l of claimLogs) claimed += BigInt(l.data);

  const ts = await blockTimestamps(provider, claimLogs.slice(-50).map((l) => l.blockNumber));
  const recentTxs: FeeTransaction[] = claimLogs
    .slice(-15)
    .reverse()
    .map((l) => ({
      hash: l.transactionHash,
      value: ethers.formatEther(BigInt(l.data)),
      timestamp: ts.get(l.blockNumber) ?? 0,
      from: launch.feeRecipient,
      type: "income" as const,
    }));

  const token = new ethers.Contract(tokenAddress, ["function symbol() view returns (string)"], provider);
  const symbol = await token.symbol().catch(() => "TOKEN");

  return {
    totalEth: ethers.formatEther(claimed),
    totalUsd: toUsd(claimed),
    unclaimedEth: ethers.formatEther(unclaimed),
    unclaimedUsd: toUsd(unclaimed),
    tokenSymbol: symbol,
    txCount: claimLogs.length,
    recentTxs,
  };
}
