import { ethers } from "ethers";

const provider = new ethers.JsonRpcProvider("https://rpc.mainnet.chain.robinhood.com");
const V2_HOOK = "0xE5e702641Ea86F4ae6cC3cDaeD2B886f976Be044";
const POOL_REGISTERED = "0x01bf263a1db1652580721573296e1a1fa70b3d4c87f61d02a69c4e1109d2d573";

async function main() {
  const current = await provider.getBlockNumber();
  // PoolRegistered(bytes32 indexed poolId, address memecoin, address quoteToken, address creator)
  for (let from = current - 8_000_000; from <= current; from += 8_000_000) {
    const to = Math.min(from + 8_000_000 - 1, current);
    const logs = await provider.getLogs({ address: V2_HOOK, topics: [POOL_REGISTERED], fromBlock: from, toBlock: to }).catch(() => []);
    if (logs.length > 0) {
      const last = logs[logs.length - 1];
      const decoded = ethers.AbiCoder.defaultAbiCoder().decode(["address", "address", "address"], last.data);
      console.log("memecoin:", decoded[0], "| quote:", decoded[1], "| creator:", decoded[2], "| block:", last.blockNumber);
      return;
    }
  }
  console.log("none in last 8M");
}
main().catch((e) => console.log("FATAL", e.message));
