// Quick verification of Pons contract reads on Robinhood Chain (4663)
import { ethers } from "ethers";

const provider = new ethers.JsonRpcProvider("https://rpc.mainnet.chain.robinhood.com");
const PONS = "0x39dBED3a2bd333467115dE45665cC57F813C4571";
const WETH = "0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73";

const V1_LEGACY = "0x0c37a24F5D23A486FA692d1500881d698B1F77a4";
const V1_LOCKER_LEGACY = "0x31ca5E101941A93A7DD6d0497928700625CF54B5";
const V2_ACTIVE = "0x7eD598BcEf8bd9Edd8C97A195C6d13f40801EC7e";
const V2_HOOK = "0xE5e702641Ea86F4ae6cC3cDaeD2B886f976Be044";
const V2_ESCROW = "0xd3AFEB2a57f70eF218Aa82451c51B2fb0416Ac9e";

const TOKEN_LAUNCHED_V2 = "0x8d4aad4953d0ca700d468f3753aa14432d1b35b43ec6409f051fb6aa43a89607";
const CLAIMED_TOPIC = "0xd8138f8a3f377c5259ca548e70e4c2de94f129f5a11036a15b69513cba2b426a";

const CHUNK = 8_000_000;
async function scanLogs(filter: { address: string; topics: (string | null)[] }, fromBlock: number, toBlock: number) {
  const out: ethers.Log[] = [];
  for (let from = fromBlock; from <= toBlock; from += CHUNK) {
    const to = Math.min(from + CHUNK - 1, toBlock);
    try {
      out.push(...(await provider.getLogs({ ...filter, fromBlock: from, toBlock: to })));
    } catch (e: any) {
      console.log(`chunk ${from}-${to} failed: ${(e.shortMessage || "").slice(0, 80)}`);
    }
  }
  return out;
}

const V1_FACTORY_ABI = [
  "function getLaunchedToken(address) view returns (tuple(address token, address deployer, address pairedToken, address positionManager, uint256 positionId, uint256 dexId, uint256 launchConfigId, uint256 restrictionsEndBlock, uint256 supply, bool isToken0, uint24 poolFee, bool exists, uint256 initialBuyAmount))",
];
const V2_FACTORY_ABI = [
  "function getLaunchedToken(address) view returns (tuple(address token, address curve, address deployer, address creatorFeeRecipient, address pairToken, uint256 graduationThreshold, uint24 poolFee, int24 tickSpacing, uint16 creatorTaxBps, bool buybackEnabled, uint8 phase, uint256 sweptQuote, uint256 sweptTokens, uint256 sweptAt, bool exists))",
];

async function main() {
  const currentBlock = await provider.getBlockNumber();
  console.log("block:", currentBlock);

  // ── v1 PONS full path ──
  const f1 = new ethers.Contract(V1_LEGACY, V1_FACTORY_ABI, provider);
  const r = await f1.getLaunchedToken(PONS);
  console.log("V1 PONS exists:", r.exists, "| deployer:", r.deployer, "| posId:", r.positionId.toString(), "| isToken0:", r.isToken0);

  const locker = new ethers.Contract(V1_LOCKER_LEGACY, [
    "function tokenProtocolFeeShares(address) view returns (uint256)",
    "function feeRedirects(address) view returns (address)",
  ], provider);
  const share = await locker.tokenProtocolFeeShares(PONS);
  const redirect = await locker.feeRedirects(PONS);
  console.log("locker protocolShare:", share.toString(), "| feeRedirect:", redirect);
  const recipient = redirect !== ethers.ZeroAddress ? redirect : r.deployer;
  console.log("=> v1 fee recipient:", recipient);

  const pm = new ethers.Contract(r.positionManager, [
    "function positions(uint256) view returns (uint96, address, address, address, uint24, int24, int24, uint128, uint256, uint256, uint128, uint128)",
  ], provider);
  const pos = await pm.positions(r.positionId);
  console.log("tokensOwed0:", pos[10].toString(), "tokensOwed1:", pos[11].toString());
  const owedWeth = r.isToken0 ? pos[11] : pos[10];
  const owedToken = r.isToken0 ? pos[10] : pos[11];
  const creatorShare = (100n - share) * 100n; // percent → bps-ish
  console.log("unclaimed WETH (creator):", ethers.formatEther((owedWeth * creatorShare) / 10000n), "| token:", ethers.formatUnits((owedToken * creatorShare) / 10000n, 18));

  // v1 claimed: WETH transfers pool->recipient
  const pool = await new ethers.Contract(PONS, ["function liquidityPool() view returns (address)"], provider).liquidityPool();
  const transferTopic = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
  const toPad = ethers.zeroPadValue(recipient.toLowerCase(), 32);
  let claimedWei = 0n;
  for (const fromAddr of [pool, V1_LOCKER_LEGACY]) {
    const fromPad = ethers.zeroPadValue(fromAddr.toLowerCase(), 32);
    const logs = await scanLogs({ address: WETH, topics: [transferTopic, fromPad, toPad] }, 8_600_000, currentBlock);
    console.log(`WETH transfers ${fromAddr.slice(0, 8)}->recipient: ${logs.length}`);
    for (const l of logs) claimedWei += BigInt(l.data);
  }
  console.log("v1 claimed WETH:", ethers.formatEther(claimedWei));

  // ── v2: find a real launched token ──
  const launchLogs = await scanLogs(
    { address: V2_ACTIVE, topics: [TOKEN_LAUNCHED_V2] },
    currentBlock - 9_000_000,
    currentBlock
  );
  console.log("\nv2 launches in last 2M blocks:", launchLogs.length);
  if (launchLogs.length > 0) {
    const lastToken = ethers.getAddress("0x" + launchLogs[launchLogs.length - 1].topics[1].slice(26));
    console.log("latest v2 token:", lastToken);
    const f2 = new ethers.Contract(V2_ACTIVE, V2_FACTORY_ABI, provider);
    const r2 = await f2.getLaunchedToken(lastToken);
    console.log("launch:", { curve: r2.curve, deployer: r2.deployer, feeRecip: r2.creatorFeeRecipient, pair: r2.pairToken, taxBps: r2.creatorTaxBps.toString(), phase: r2.phase.toString(), poolFee: r2.poolFee.toString(), tick: r2.tickSpacing.toString(), buyback: r2.buybackEnabled });

    // escrow claimable
    const escrow = new ethers.Contract(V2_ESCROW, [
      "function balanceOf(address) view returns (uint256)",
      "function balanceOfToken(address,address) view returns (uint256)",
    ], provider);
    const isEthPair = r2.pairToken === ethers.ZeroAddress;
    const claimable = isEthPair ? await escrow.balanceOf(r2.creatorFeeRecipient) : await escrow.balanceOfToken(r2.creatorFeeRecipient, r2.pairToken);
    console.log("escrow claimable:", ethers.formatEther(claimable), isEthPair ? "ETH" : "quoteToken");

    // poolId + pending fees
    const [c0, c1] = r2.pairToken.toLowerCase() < lastToken.toLowerCase() ? [r2.pairToken, lastToken] : [lastToken, r2.pairToken];
    const poolId = ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(
      ["address", "address", "uint24", "int24", "address"],
      [c0, c1, r2.poolFee, r2.tickSpacing, V2_HOOK]
    ));
    console.log("poolId:", poolId);
    const hook = new ethers.Contract(V2_HOOK, [
      "function pendingFees(bytes32,address) view returns (uint256)",
      "function pendingCreatorTax(bytes32,address) view returns (uint256)",
    ], provider);
    const pf0 = await hook.pendingFees(poolId, c0);
    const pf1 = await hook.pendingFees(poolId, c1);
    const pt0 = await hook.pendingCreatorTax(poolId, c0);
    const pt1 = await hook.pendingCreatorTax(poolId, c1);
    console.log("pendingFees c0/c1:", pf0.toString(), pf1.toString(), "| tax c0/c1:", pt0.toString(), pt1.toString());

    // claimed events for recipient
    const recipPad = ethers.zeroPadValue(r2.creatorFeeRecipient.toLowerCase(), 32);
    const claimLogs = await scanLogs({ address: V2_ESCROW, topics: [CLAIMED_TOPIC, recipPad] }, 26_000_000, currentBlock);
    let claimed = 0n;
    for (const l of claimLogs) claimed += BigInt(l.data);
    console.log("claimed ETH events:", claimLogs.length, "total:", ethers.formatEther(claimed));

    // curve pending if phase 0
    if (Number(r2.phase) === 0) {
      const curve = new ethers.Contract(r2.curve, [
        "function quoteFeeBalance() view returns (uint256)",
        "function creatorTaxBalance() view returns (uint256)",
      ], provider);
      const qfb = await curve.quoteFeeBalance();
      const ctb = await curve.creatorTaxBalance();
      console.log("curve quoteFeeBalance:", qfb.toString(), "| creatorTaxBalance:", ctb.toString());
    }
  }
}

main().catch((e) => console.log("FATAL", e.message));
