// ─── Pons launchpad support (pons.family, Robinhood Chain 4663) ──────────────
// Detects tokens launched via Pons v1 (Uniswap v3 locked positions) and v2
// (bonding curve -> Uniswap v4 pool), and reads creator fee earnings from the
// protocol's escrow / locked positions instead of generic wallet scanning.

import { ethers } from "ethers";
import { ChainConfig, FeeIncome, FeeTransaction } from "./types";

// v2 stacks: factory -> hook + escrow that belong together (docs.ponsfamily.com/developers/contracts)
interface PonsV2Stack {
  factory: string;
  hook: string;
  escrow: string;
  deployBlock: number;
  launchTopic?: string; // defaults to TOKEN_LAUNCHED_V2; newer stacks emit their own event
}

const PONS_V2_STACKS: PonsV2Stack[] = [
  {
    factory: "0x7eD598BcEf8bd9Edd8C97A195C6d13f40801EC7e",
    hook: "0xE5e702641Ea86F4ae6cC3cDaeD2B886f976Be044",
    escrow: "0xd3AFEB2a57f70eF218Aa82451c51B2fb0416Ac9e",
    deployBlock: 26_841_846,
  },
  {
    factory: "0x7E1EAbd52Ae29598e6483F72dCf1a70b14284dB8",
    hook: "0x8e99D2009D60A917e9B1c00C04C077b8c0c3a044",
    escrow: "0xbc39B6502E1a6Ab36E4A5c5026A35F08342A0A9c",
    deployBlock: 8_600_000, // archived stack predates active; pons starts ~8.6M
  },
  {
    factory: "0xD3C2280f23d813BE8F9A6B5452753efFF7799fd7",
    hook: "0x8E397FA55822437BCA19cEBfe5aF9B23B09D2044",
    escrow: "0xB4aB0E615F13859fb612f4163d48D3aFE6bFAC78",
    deployBlock: 8_600_000,
  },
  {
    // PonsV2LaunchDeployer stack (Dec 2026): direct v4-pool launches, no curve phase.
    // Shares Orynth's PoolManager; hook = PonsV2MemeHook, escrow = PonsV2FeeEscrow.
    factory: "0x134216dE473810945cD63d6c874e7a5c42E64ced",
    hook: "0xB496109611aAFb4F4B3792fff19F7bc80e5D65Cc",
    escrow: "0xBb7CfC31ce0f041D8C63C6A21d8C1076e29EE95C",
    deployBlock: 127_500_000,
    launchTopic: "0x85233385d7c2d337976a76494ae7c60c53442ad0843d53bbbcbe028bdc35c851",
  },
];

// Migration factories share the archived stack's escrow (and its hook handles their pools)
const PONS_V2_MIGRATION_FACTORIES = [
  "0x050e5C224466e2d377a7E555E139D51268239b39",
  "0xF72c4Be7C8D3071537436c37ee8f84E9F61227d1",
  "0x22E9504714C7cdFb464863D3c7Df61b27B05ef79",
];

const ALL_V2_HOOKS = PONS_V2_STACKS.map((s) => s.hook);

const PONS_V1_STACKS = [
  {
    factory: "0xF4fC0CD27fC8EcF17E55eE4c3f7201897dF3eb75",
    locker: "0x10F2756e373bAb14999fdC9177587D51D30a1Cf5",
    indexFrom: 39_010_564,
  },
  {
    factory: "0xA5aAb3F0c6EeadF30Ef1D3Eb997108E976351feB",
    locker: "0x736D76699C26D0d966744cAe304C000d471f7F35",
    indexFrom: 8_991_118,
  },
  {
    factory: "0x0c37a24F5D23A486FA692d1500881d698B1F77a4",
    locker: "0x31ca5E101941A93A7DD6d0497928700625CF54B5",
    indexFrom: 8_600_612,
  },
];

const V2_FACTORY_ABI = [
  "function getLaunchedToken(address) view returns (tuple(address token, address curve, address deployer, address creatorFeeRecipient, address pairToken, uint256 graduationThreshold, uint24 poolFee, int24 tickSpacing, uint16 creatorTaxBps, bool buybackEnabled, uint8 phase, uint256 sweptQuote, uint256 sweptTokens, uint256 sweptAt, bool exists))",
  "function getLaunchFeePolicy(address) view returns (tuple(address protocolFeeRecipient, uint16 protocolFeeShareBps, uint16 buybackBurnBps, uint16 hookFeeBps, uint16 maxInternalPriceImpactBps))",
];
const V1_FACTORY_ABI = [
  "function getLaunchedToken(address) view returns (tuple(address token, address deployer, address pairedToken, address positionManager, uint256 positionId, uint256 dexId, uint256 launchConfigId, uint256 restrictionsEndBlock, uint256 supply, bool isToken0, uint24 poolFee, bool exists, uint256 initialBuyAmount))",
];
const ESCROW_ABI = [
  "function balanceOf(address) view returns (uint256)",
  "function balanceOfToken(address,address) view returns (uint256)",
];
const HOOK_ABI = [
  "function pendingFees(bytes32,address) view returns (uint256)",
  "function pendingCreatorTax(bytes32,address) view returns (uint256)",
];
const CURVE_ABI = [
  "function quoteFeeBalance() view returns (uint256)",
  "function creatorTaxBalance() view returns (uint256)",
];
const V1_LOCKER_ABI = [
  "function tokenProtocolFeeShares(address) view returns (uint256)",
  "function feeRedirects(address) view returns (address)",
];
const POSITION_MANAGER_ABI = [
  "function positions(uint256) view returns (uint96, address, address, address, uint24, int24, int24, uint128, uint256, uint256, uint128, uint128)",
];
const ERC20_ABI = [
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
];

const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const ESCROW_CLAIMED_TOPIC = "0xd8138f8a3f377c5259ca548e70e4c2de94f129f5a11036a15b69513cba2b426a"; // Claimed(recipient, amount)
const ESCROW_CLAIMED_TOKEN_TOPIC = "0xdbc1ea3a8459e4c7e11fb385b52bbb5cc8c8ab85eec5d883ac9aa78c171f5141"; // ClaimedToken(recipient, token, amount)

// Robinhood public RPC rejects eth_getLogs ranges over 10M blocks
const LOG_CHUNK = 8_000_000;
const MAX_LOG_ATTEMPTS = 3;

export interface PonsLaunch {
  generation: "v1" | "v2";
  feeRecipient: string;
  deployer: string;
  // v2
  v2?: {
    stackIndex: number; // index into PONS_V2_STACKS for escrow/hook
    curve: string;
    pairToken: string; // zero address = ETH pair
    poolFee: number;
    tickSpacing: number;
    creatorTaxBps: number;
    buybackEnabled: boolean;
    phase: number;
    protocolFeeShareBps: number;
    migrationFactory?: string;
  };
  // v1
  v1?: {
    locker: string;
    poolAddress: string;
    positionManager: string;
    positionId: bigint;
    isToken0: boolean;
    protocolSharePercent: bigint;
    poolFee: number;
    scanFrom: number;
  };
}

const SCAN_BATCH = 4;

export async function scanLogsChunked(
  provider: ethers.JsonRpcProvider,
  filter: { address: string; topics: (string | null)[] },
  fromBlock: number,
  toBlock: number
): Promise<ethers.Log[]> {
  const chunks: { fromBlock: number; toBlock: number }[] = [];
  for (let from = fromBlock; from <= toBlock; from += LOG_CHUNK) {
    chunks.push({ fromBlock: from, toBlock: Math.min(from + LOG_CHUNK - 1, toBlock) });
  }
  const out: ethers.Log[] = [];
  for (let i = 0; i < chunks.length; i += SCAN_BATCH) {
    const results = await Promise.all(
      chunks.slice(i, i + SCAN_BATCH).map(async (chunk) => {
        for (let attempt = 0; attempt < MAX_LOG_ATTEMPTS; attempt++) {
          try {
            return await provider.getLogs({ ...filter, ...chunk });
          } catch {
            if (attempt === MAX_LOG_ATTEMPTS - 1) {
              console.error(`[Pons] getLogs chunk ${chunk.fromBlock}-${chunk.toBlock} failed after ${MAX_LOG_ATTEMPTS} attempts on ${filter.address}`);
              return [] as ethers.Log[];
            }
            await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
          }
        }
        return [] as ethers.Log[];
      })
    );
    for (const logs of results) out.push(...logs);
  }
  return out;
}

export async function blockTimestamps(provider: ethers.JsonRpcProvider, blockNumbers: number[]): Promise<Map<number, number>> {
  const unique = [...new Set(blockNumbers)].slice(0, 400);
  const map = new Map<number, number>();
  const BATCH = 25;
  for (let i = 0; i < unique.length; i += BATCH) {
    const batch = await Promise.allSettled(unique.slice(i, i + BATCH).map((n) => provider.getBlock(n)));
    batch.forEach((res, j) => {
      if (res.status === "fulfilled" && res.value) map.set(unique[i + j], res.value.timestamp);
    });
  }
  return map;
}

export async function detectPonsLaunch(tokenAddress: string, chain: ChainConfig): Promise<PonsLaunch | null> {
  if (chain.chainId !== 4663) return null;
  const provider = new ethers.JsonRpcProvider(chain.rpcUrl);
  const token = ethers.getAddress(tokenAddress);

  // v2 factories first (all current launches)
  const v2Stacks = [...PONS_V2_STACKS.map((s, i) => ({ ...s, migration: false, stackIndex: i })),
    ...PONS_V2_MIGRATION_FACTORIES.map((f) => ({ factory: f, hook: PONS_V2_STACKS[1].hook, escrow: PONS_V2_STACKS[1].escrow, deployBlock: PONS_V2_STACKS[1].deployBlock, migration: true, stackIndex: 1 }))];

  const v2Results = await Promise.allSettled(
    v2Stacks.map(async (s) => {
      const factory = new ethers.Contract(s.factory, V2_FACTORY_ABI, provider);
      const r = await factory.getLaunchedToken(token);
      return { s, r };
    })
  );
  for (const res of v2Results) {
    if (res.status === "fulfilled" && res.value.r.exists) {
      const { s, r } = res.value;
      let protocolFeeShareBps = 3000;
      try {
        const policy = await new ethers.Contract(s.factory, V2_FACTORY_ABI, provider).getLaunchFeePolicy(token);
        protocolFeeShareBps = Number(policy.protocolFeeShareBps);
      } catch {}
      return {
        generation: "v2",
        feeRecipient: ethers.getAddress(r.creatorFeeRecipient),
        deployer: ethers.getAddress(r.deployer),
        v2: {
          stackIndex: s.stackIndex,
          curve: ethers.getAddress(r.curve),
          pairToken: ethers.getAddress(r.pairToken),
          poolFee: Number(r.poolFee),
          tickSpacing: Number(r.tickSpacing),
          creatorTaxBps: Number(r.creatorTaxBps),
          buybackEnabled: r.buybackEnabled,
          phase: Number(r.phase),
          protocolFeeShareBps,
          migrationFactory: s.migration ? s.factory : undefined,
        },
      };
    }
  }

  // v1 factories (non-matching factories revert with TokenNotFound)
  const v1Results = await Promise.allSettled(
    PONS_V1_STACKS.map(async (s) => {
      const factory = new ethers.Contract(s.factory, V1_FACTORY_ABI, provider);
      const r = await factory.getLaunchedToken(token);
      return { s, r };
    })
  );
  for (const res of v1Results) {
    if (res.status === "fulfilled" && res.value.r.exists) {
      const { s, r } = res.value;
      const locker = new ethers.Contract(s.locker, V1_LOCKER_ABI, provider);
      const [share, redirect] = await Promise.all([
        locker.tokenProtocolFeeShares(token).catch(() => 0n),
        locker.feeRedirects(token).catch(() => ethers.ZeroAddress),
      ]);
      const feeRecipient = redirect !== ethers.ZeroAddress ? ethers.getAddress(redirect) : ethers.getAddress(r.deployer);
      let poolAddress = "";
      try {
        poolAddress = ethers.getAddress(await new ethers.Contract(token, ["function liquidityPool() view returns (address)"], provider).liquidityPool());
      } catch {}
      return {
        generation: "v1",
        feeRecipient,
        deployer: ethers.getAddress(r.deployer),
        v1: {
          locker: s.locker,
          poolAddress,
          positionManager: ethers.getAddress(r.positionManager),
          positionId: r.positionId,
          isToken0: r.isToken0,
          protocolSharePercent: share,
          poolFee: Number(r.poolFee),
          scanFrom: s.indexFrom,
        },
      };
    }
  }

  return null;
}

function emptyIncome(): FeeIncome {
  return { totalEth: "0", totalUsd: null, unclaimedEth: "0", unclaimedUsd: null, txCount: 0, recentTxs: [] };
}

const TOKEN_LAUNCHED_V2 = "0x8d4aad4953d0ca700d468f3753aa14432d1b35b43ec6409f051fb6aa43a89607"; // TokenLaunched(token, curve, deployer, pairToken, launchConfigId, graduationThreshold)

// Launch timestamp: v2 emits TokenLaunched on the factory; v1's launch is the
// locked LP position mint, so the position NFT's first Transfer is the launch.
export async function getLaunchTimestamp(
  launch: PonsLaunch,
  tokenAddress: string,
  chain: ChainConfig
): Promise<number | null> {
  const provider = new ethers.JsonRpcProvider(chain.rpcUrl);
  const currentBlock = await provider.getBlockNumber();
  try {
    let logs: ethers.Log[] = [];
    if (launch.generation === "v2" && launch.v2) {
      const stack = PONS_V2_STACKS[launch.v2.stackIndex];
      const factoryAddr = launch.v2.migrationFactory ?? stack.factory;
      logs = await scanLogsChunked(
        provider,
        { address: factoryAddr, topics: [stack.launchTopic ?? TOKEN_LAUNCHED_V2, ethers.zeroPadValue(tokenAddress.toLowerCase(), 32)] },
        stack.deployBlock,
        currentBlock
      );
    } else if (launch.v1) {
      logs = await scanLogsChunked(
        provider,
        {
          address: launch.v1.positionManager,
          topics: [TRANSFER_TOPIC, null, null, ethers.zeroPadValue(ethers.toBeHex(launch.v1.positionId), 32)],
        },
        launch.v1.scanFrom,
        currentBlock
      );
    }
    if (!logs.length) return null;
    const tsMap = await blockTimestamps(provider, [logs[0].blockNumber]);
    return tsMap.get(logs[0].blockNumber) ?? null;
  } catch {
    return null;
  }
}

async function erc20Meta(provider: ethers.JsonRpcProvider, addr: string): Promise<{ symbol: string; decimals: number }> {
  try {
    const c = new ethers.Contract(addr, ERC20_ABI, provider);
    const [symbol, decimals] = await Promise.all([c.symbol(), c.decimals()]);
    return { symbol, decimals: Number(decimals) };
  } catch {
    return { symbol: "TOKEN", decimals: 18 };
  }
}

async function getV2Income(launch: PonsLaunch, tokenAddress: string, chain: ChainConfig, ethPrice: number | null): Promise<FeeIncome> {
  const v2 = launch.v2!;
  const stack = PONS_V2_STACKS[v2.stackIndex];
  const provider = new ethers.JsonRpcProvider(chain.rpcUrl);
  const currentBlock = await provider.getBlockNumber();
  const isEthPair = v2.pairToken === ethers.ZeroAddress;
  const creatorShare = 1 - v2.protocolFeeShareBps / 10_000;

  // Claimed: escrow Claimed (ETH pairs) or ClaimedToken (ERC-20 pairs) events for the recipient
  const recipPad = ethers.zeroPadValue(launch.feeRecipient.toLowerCase(), 32);
  const claimFilter = isEthPair
    ? { address: stack.escrow, topics: [ESCROW_CLAIMED_TOPIC, recipPad] }
    : { address: stack.escrow, topics: [ESCROW_CLAIMED_TOKEN_TOPIC, recipPad, ethers.zeroPadValue(v2.pairToken.toLowerCase(), 32)] };
  const claimLogs = await scanLogsChunked(provider, claimFilter, stack.deployBlock, currentBlock);
  const claimedRaw = claimLogs.reduce((acc, l) => acc + BigInt(l.data), 0n);

  // Buyback-enabled launches also pay out vested launch tokens (ClaimedToken on the launch token)
  let vestClaimLogs: ethers.Log[] = [];
  let claimedTokenRaw = 0n;
  if (v2.buybackEnabled) {
    vestClaimLogs = await scanLogsChunked(
      provider,
      { address: stack.escrow, topics: [ESCROW_CLAIMED_TOKEN_TOPIC, recipPad, ethers.zeroPadValue(tokenAddress.toLowerCase(), 32)] },
      stack.deployBlock,
      currentBlock
    );
    claimedTokenRaw = vestClaimLogs.reduce((acc, l) => acc + BigInt(l.data), 0n);
  }

  const tsMap = await blockTimestamps(provider, [...claimLogs.slice(-500), ...vestClaimLogs.slice(-500)].map((l) => l.blockNumber));
  const recentTxs: FeeTransaction[] = claimLogs
    .slice(-500)
    .reverse()
    .map((l) => ({
      hash: l.transactionHash,
      value: isEthPair ? ethers.formatEther(l.data) : l.data,
      timestamp: tsMap.get(l.blockNumber) ?? 0,
      from: stack.escrow,
      to: launch.feeRecipient,
      type: "income" as const,
    }));

  const tokenMeta = await erc20Meta(provider, tokenAddress);
  const vestTxs: FeeTransaction[] = vestClaimLogs
    .slice(-500)
    .reverse()
    .map((l) => ({
      hash: l.transactionHash,
      value: ethers.formatUnits(l.data, tokenMeta.decimals),
      timestamp: tsMap.get(l.blockNumber) ?? 0,
      from: stack.escrow,
      to: launch.feeRecipient,
      type: "income" as const,
    }));

  // Unclaimed: escrow ledger balance + unswept accrual on curve (phase 0) or hook (phase 2)
  const escrow = new ethers.Contract(stack.escrow, ESCROW_ABI, provider);
  const claimable = isEthPair
    ? await escrow.balanceOf(launch.feeRecipient).catch(() => 0n)
    : await escrow.balanceOfToken(launch.feeRecipient, v2.pairToken).catch(() => 0n);

  // Pending accrual keeps fee and tax separate: the 1% fee splits with the
  // protocol, the creator tax is 100% the creator's.
  let pendingQuote = 0n;
  let pendingToken = 0n;
  if ((v2.phase === 0 || v2.phase === 1) && v2.curve !== ethers.ZeroAddress) {
    // Still on the bonding curve: fees accrue in the quote asset
    try {
      const curve = new ethers.Contract(v2.curve, CURVE_ABI, provider);
      const [feeBal, taxBal] = await Promise.all([curve.quoteFeeBalance(), curve.creatorTaxBalance()]);
      pendingQuote += BigInt(Math.floor(Number(feeBal) * creatorShare)) + BigInt(taxBal);
    } catch {}
  } else if (v2.phase === 2) {
    // Graduated: pending lives on the hook, keyed by poolId (per currency)
    const hooks = v2.migrationFactory ? ALL_V2_HOOKS : [stack.hook];
    for (const hookAddr of hooks) {
      const [c0, c1] =
        v2.pairToken.toLowerCase() < tokenAddress.toLowerCase()
          ? [v2.pairToken, tokenAddress]
          : [tokenAddress, v2.pairToken];
      const poolId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ["address", "address", "uint24", "int24", "address"],
          [c0, c1, v2.poolFee, v2.tickSpacing, hookAddr]
        )
      );
      const hook = new ethers.Contract(hookAddr, HOOK_ABI, provider);
      const quoteCurrency = v2.pairToken;
      const [pfQuote, pfToken, ptQuote, ptToken] = await Promise.all([
        hook.pendingFees(poolId, quoteCurrency).catch(() => 0n),
        hook.pendingFees(poolId, tokenAddress).catch(() => 0n),
        hook.pendingCreatorTax(poolId, quoteCurrency).catch(() => 0n),
        hook.pendingCreatorTax(poolId, tokenAddress).catch(() => 0n),
      ]);
      const q = BigInt(Math.floor(Number(pfQuote) * creatorShare)) + BigInt(ptQuote);
      const t = BigInt(Math.floor(Number(pfToken) * creatorShare)) + BigInt(ptToken);
      pendingQuote += q;
      pendingToken += t;
      if (q > 0n || t > 0n) break; // found the right hook
    }
  }
  const pendingQuoteCreator = pendingQuote;
  const pendingTokenCreator = pendingToken;

  if (isEthPair) {
    const unclaimedWei = claimable + pendingQuoteCreator;
    const claimedEth = parseFloat(ethers.formatEther(claimedRaw));
    const unclaimedEth = parseFloat(ethers.formatEther(unclaimedWei));
    return {
      totalEth: ethers.formatEther(claimedRaw),
      totalUsd: ethPrice ? (claimedEth * ethPrice).toFixed(2) : null,
      unclaimedEth: ethers.formatEther(unclaimedWei),
      unclaimedUsd: ethPrice ? (unclaimedEth * ethPrice).toFixed(2) : null,
      unclaimedTokenAmount: pendingTokenCreator > 0n ? ethers.formatUnits(pendingTokenCreator, tokenMeta.decimals) : undefined,
      claimedTokenAmount: claimedTokenRaw > 0n ? ethers.formatUnits(claimedTokenRaw, tokenMeta.decimals) : undefined,
      tokenSymbol: tokenMeta.symbol,
      txCount: claimLogs.length + vestClaimLogs.length,
      recentTxs: [...recentTxs, ...vestTxs].sort((a, b) => b.timestamp - a.timestamp).slice(0, 500),
    };
  }

  // ERC-20 paired launch: earnings are denominated in the quote asset
  const quoteMeta = await erc20Meta(provider, v2.pairToken);
  const unclaimedQuote = claimable + pendingQuoteCreator;
  return {
    totalEth: "0",
    totalUsd: null,
    unclaimedEth: "0",
    unclaimedUsd: null,
    unclaimedTokenAmount: pendingTokenCreator > 0n ? ethers.formatUnits(pendingTokenCreator, tokenMeta.decimals) : undefined,
    claimedTokenAmount: claimedTokenRaw > 0n ? ethers.formatUnits(claimedTokenRaw, tokenMeta.decimals) : undefined,
    tokenSymbol: tokenMeta.symbol,
    quoteAsset: {
      symbol: quoteMeta.symbol,
      claimed: ethers.formatUnits(claimedRaw, quoteMeta.decimals),
      unclaimed: ethers.formatUnits(unclaimedQuote, quoteMeta.decimals),
    },
    txCount: claimLogs.length + vestClaimLogs.length,
    recentTxs: [...recentTxs.map((t) => ({ ...t, value: ethers.formatUnits(t.value, quoteMeta.decimals) })), ...vestTxs]
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 500),
  };
}

async function getV1Income(launch: PonsLaunch, tokenAddress: string, chain: ChainConfig, ethPrice: number | null): Promise<FeeIncome> {
  const v1 = launch.v1!;
  const provider = new ethers.JsonRpcProvider(chain.rpcUrl);
  const currentBlock = await provider.getBlockNumber();
  const creatorShareBps = (100n - v1.protocolSharePercent) * 100n; // percent -> share of 10000

  // Unclaimed: fees accrued inside the locked v3 position
  let unclaimedWeth = 0n;
  let unclaimedToken = 0n;
  try {
    const pm = new ethers.Contract(v1.positionManager, POSITION_MANAGER_ABI, provider);
    const pos = await pm.positions(v1.positionId);
    const owed0 = BigInt(pos[10]);
    const owed1 = BigInt(pos[11]);
    const owedWeth = v1.isToken0 ? owed1 : owed0;
    const owedToken = v1.isToken0 ? owed0 : owed1;
    unclaimedWeth = (owedWeth * creatorShareBps) / 10_000n;
    unclaimedToken = (owedToken * creatorShareBps) / 10_000n;
  } catch {}

  // Claimed: payout transfers from the pool or the locker to the fee recipient
  const recipPad = ethers.zeroPadValue(launch.feeRecipient.toLowerCase(), 32);
  const fromAddrs = [v1.poolAddress, v1.locker].filter(Boolean);
  const scanResults = await Promise.all(
    fromAddrs.map((from) => {
      const fromPad = ethers.zeroPadValue(from.toLowerCase(), 32);
      return Promise.all([
        chain.wethAddress
          ? scanLogsChunked(provider, { address: chain.wethAddress, topics: [TRANSFER_TOPIC, fromPad, recipPad] }, v1.scanFrom, currentBlock)
          : Promise.resolve([] as ethers.Log[]),
        scanLogsChunked(provider, { address: tokenAddress, topics: [TRANSFER_TOPIC, fromPad, recipPad] }, v1.scanFrom, currentBlock),
      ]);
    })
  );
  let claimedWeth = 0n;
  let claimedToken = 0n;
  const claimLogs: ethers.Log[] = [];
  for (const [wethLogs, tokenLogs] of scanResults) {
    for (const l of wethLogs) claimedWeth += BigInt(l.data);
    for (const l of tokenLogs) claimedToken += BigInt(l.data);
    claimLogs.push(...wethLogs);
  }
  claimLogs.sort((a, b) => b.blockNumber - a.blockNumber);

  const tsMap = await blockTimestamps(provider, claimLogs.slice(0, 500).map((l) => l.blockNumber));
  const recentTxs: FeeTransaction[] = claimLogs.slice(0, 500).map((l) => ({
    hash: l.transactionHash,
    value: ethers.formatEther(l.data),
    timestamp: tsMap.get(l.blockNumber) ?? 0,
    from: ethers.getAddress("0x" + l.topics[1].slice(26)),
    to: launch.feeRecipient,
    type: "income" as const,
  }));

  const tokenMeta = await erc20Meta(provider, tokenAddress);
  const claimedEth = parseFloat(ethers.formatEther(claimedWeth));
  const unclaimedEth = parseFloat(ethers.formatEther(unclaimedWeth));

  return {
    totalEth: ethers.formatEther(claimedWeth),
    totalUsd: ethPrice ? (claimedEth * ethPrice).toFixed(2) : null,
    unclaimedEth: ethers.formatEther(unclaimedWeth),
    unclaimedUsd: ethPrice ? (unclaimedEth * ethPrice).toFixed(2) : null,
    unclaimedTokenAmount: unclaimedToken > 0n ? ethers.formatUnits(unclaimedToken, tokenMeta.decimals) : undefined,
    claimedTokenAmount: claimedToken > 0n ? ethers.formatUnits(claimedToken, tokenMeta.decimals) : undefined,
    tokenSymbol: tokenMeta.symbol,
    txCount: claimLogs.length,
    recentTxs,
  };
}

export async function getPonsFeeIncome(
  launch: PonsLaunch,
  tokenAddress: string,
  chain: ChainConfig,
  ethPrice: number | null
): Promise<FeeIncome> {
  try {
    if (launch.generation === "v2") return await getV2Income(launch, tokenAddress, chain, ethPrice);
    return await getV1Income(launch, tokenAddress, chain, ethPrice);
  } catch {
    return emptyIncome();
  }
}
