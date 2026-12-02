// Deploy SniffAirdropClaim to Robinhood Chain.
// Key comes from contracts/.env (DEPLOYER_KEY=...) which is gitignored.
//   npx tsx scripts/deploy-airdrop.ts
import { ethers } from "ethers";
import * as fs from "fs";

const RPC = "https://rpc.mainnet.chain.robinhood.com";
const TOKEN = "0xc672b8804dd295d32b18400328616f231fb23a28"; // $SNIFF
const MERKLE_ROOT = "0x19750035faec652d1bed455456027f21786871b3e537d8c08e5ab690cf6a0c6b"; // 66 wallets, 3M pool

const env = fs.readFileSync("contracts/.env", "utf-8");
const key = env.match(/DEPLOYER_KEY=(\S+)/)?.[1];
if (!key) throw new Error("DEPLOYER_KEY not found in contracts/.env");

const provider = new ethers.JsonRpcProvider(RPC);
const wallet = new ethers.Wallet(key.startsWith("0x") ? key : `0x${key}`, provider);

const abi = JSON.parse(fs.readFileSync("tmp_airdrop_abi.json", "utf-8"));
const bytecode = fs.readFileSync("tmp_airdrop_bin.txt", "utf-8").trim();

(async () => {
  const [net, bal] = await Promise.all([provider.getNetwork(), provider.getBalance(wallet.address)]);
  console.log(`deployer: ${wallet.address} | chain ${net.chainId} | balance ${ethers.formatEther(bal)} ETH`);
  if (net.chainId !== 4663n) throw new Error("wrong chain");
  if (bal === 0n) throw new Error("deployer has no ETH for gas");

  const factory = new ethers.ContractFactory(abi, "0x" + bytecode, wallet);
  const contract = await factory.deploy(TOKEN, MERKLE_ROOT);
  console.log("deploy tx:", contract.deploymentTransaction()?.hash);
  await contract.waitForDeployment();
  const addr = await contract.getAddress();
  console.log("DEPLOYED:", addr);

  // verify constructor args landed
  const c = new ethers.Contract(addr, abi, provider);
  const [t, r, owner, deadline] = await Promise.all([c.token(), c.merkleRoot(), c.owner(), c.claimDeadline()]);
  console.log("token:", t, "| root matches:", r === MERKLE_ROOT, "| owner:", owner);
  console.log("claim deadline:", new Date(Number(deadline) * 1000).toISOString());
})();
