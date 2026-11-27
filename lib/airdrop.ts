import { ethers } from "ethers";

// ─── Robinhood Chain ────────────────────────────────────────
export const ROBINHOOD_CHAIN_ID = 4663;
export const ROBINHOOD_RPC = "https://rpc.mainnet.chain.robinhood.com";

// ─── Airdrop Claim Contract (set after deploy on Robinhood) ──
export const AIRDROP_CONTRACT = "0x0000000000000000000000000000000000000000"; // TODO: deploy address

export const AIRDROP_ABI = [
  "function claim(uint256 index, address account, uint256 amount, bytes32[] proof) external",
  "function isClaimed(uint256 index) view returns (bool)",
  "function claimDeadline() view returns (uint256)",
  "function merkleRoot() view returns (bytes32)",
];

export type AirdropEntry = {
  index: number;
  amount: string;
  amountFormatted: string;
  proof: string[];
};

export type AirdropData = {
  meta: { root: string; pool: string; wallets: number };
  claims: Record<string, AirdropEntry>;
};

let cached: AirdropData | null = null;

export async function loadAirdropData(): Promise<AirdropData> {
  if (cached) return cached;
  const res = await fetch("/airdrop-merkle.json");
  if (!res.ok) throw new Error("airdrop data not available");
  cached = await res.json();
  return cached!;
}

// Case-insensitive eligibility lookup
export function findClaim(data: AirdropData, address: string): AirdropEntry | null {
  try {
    const checksummed = ethers.getAddress(address);
    return data.claims[checksummed] ?? null;
  } catch {
    return null;
  }
}

export function getAirdropContractReadOnly() {
  const provider = new ethers.JsonRpcProvider(ROBINHOOD_RPC);
  return new ethers.Contract(AIRDROP_CONTRACT, AIRDROP_ABI, provider);
}

export function getAirdropContract(signer: ethers.JsonRpcSigner) {
  return new ethers.Contract(AIRDROP_CONTRACT, AIRDROP_ABI, signer);
}
