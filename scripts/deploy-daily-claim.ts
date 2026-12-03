// Deploy SniffDailyClaimV2 (daily faucet) to Robinhood Chain.
// Key comes from contracts/.env (DEPLOYER_KEY=...) which is gitignored.
//   npx tsx scripts/deploy-daily-claim.ts
import { ethers } from "ethers";
import * as fs from "fs";

const RPC = "https://rpc.mainnet.chain.robinhood.com";
const TOKEN = "0xc672b8804dd295d32b18400328616f231fb23a28"; // $SNIFF

const env = fs.readFileSync("contracts/.env", "utf-8");
const key = env.match(/DEPLOYER_KEY=(\S+)/)?.[1];
if (!key) throw new Error("DEPLOYER_KEY not found in contracts/.env");

const provider = new ethers.JsonRpcProvider(RPC);
const wallet = new ethers.Wallet(key.startsWith("0x") ? key : `0x${key}`, provider);

const abi = JSON.parse(fs.readFileSync("tmp_daily_abi.json", "utf-8"));
const bytecode = fs.readFileSync("tmp_daily_bin.txt", "utf-8").trim();

(async () => {
  const [net, bal] = await Promise.all([provider.getNetwork(), provider.getBalance(wallet.address)]);
  console.log(`deployer: ${wallet.address} | chain ${net.chainId} | balance ${ethers.formatEther(bal)} ETH`);
  if (net.chainId !== 4663n) throw new Error("wrong chain");
  if (bal === 0n) throw new Error("deployer has no ETH for gas");

  const factory = new ethers.ContractFactory(abi, "0x" + bytecode, wallet);
  const contract = await factory.deploy(TOKEN);
  console.log("deploy tx:", contract.deploymentTransaction()?.hash);
  await contract.waitForDeployment();
  const addr = await contract.getAddress();
  console.log("DEPLOYED:", addr);

  const c = new ethers.Contract(addr, abi, provider);
  const [t, owner, reward, price] = await Promise.all([c.sniffToken(), c.owner(), c.dailyReward(), c.shieldPrice()]);
  console.log("token:", t, "| owner:", owner);
  console.log("dailyReward:", ethers.formatEther(reward), "| shieldPrice:", ethers.formatEther(price));
})();
