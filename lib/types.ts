export type ChainConfig = {
  id: string;
  name: string;
  chainId: number;
  explorerUrl: string;
  blockscoutApi: string;
  rpcUrl: string;
  wethAddress: string;
  uniV3Factory: string;
  clankerLocker?: string;
  clankerLockerFeeConversion?: string;
  clankerLpLocker?: string;
  nativeSymbol: string;
  icon: string;
  iconSrc?: string;
  enabled: boolean;
};

export type TaxRates = {
  buyTax: number;
  sellTax: number;
};

export type FeeWallet = {
  address: string;
  label: string;
};

export type FeeTransaction = {
  hash: string;
  value: string;
  timestamp: number;
  from: string;
  to?: string;
  type?: "income" | "withdrawal" | "trade";
};

export type FeeIncome = {
  totalEth: string;
  totalUsd: string | null;
  unclaimedEth?: string;
  unclaimedUsd?: string | null;
  unclaimedTokenAmount?: string;
  claimedTokenAmount?: string;
  tokenSymbol?: string;
  // Non-ETH quote asset earnings (e.g. USDG-paired Pons launches)
  quoteAsset?: {
    symbol: string;
    claimed: string;
    unclaimed: string;
  };
  txCount: number;
  recentTxs: FeeTransaction[];
};

export type TokenInfo = {
  address: string;
  name: string;
  symbol: string;
  totalSupply: string;
  totalSupplyRaw: string;
  owner: string;
  deployedAt?: string;
  deployer?: string;
};

export type AnalysisResult = {
  token: TokenInfo;
  taxRates: TaxRates | null;
  feeWallets: FeeWallet[];
  feeIncome: FeeIncome; // Default (Token Specific)
  allWalletIncome?: FeeIncome;
  poolAddress: string | null;
  chain: string;
  contractVerified: boolean;
  contractAddress: string;
  tokenTrades: FeeTransaction[];
  volumeEth?: string;
  poolName?: string;
  platform?: "clanker" | "wow" | "bankr" | "pons" | "orynth" | "generic";
  subPlatform?: string;
  securityRisk?: SecurityRisk;
  creatorAddress?: string;
  holdersCount?: number;
  creatorTakePct?: number;
};

export type SecurityRisk = {
  score: number; // 0-100
  riskLevel: "Low" | "Medium" | "High" | "Critical";
  isRenounced: boolean;
  isVerified: boolean;
  isMintable: boolean;
  top10Concentration: number;
  isLiquidityLocked: boolean;
  liquidityLockedPercent: number;
  devHoldingPercent: number;
  riskFlags: {
    type: "success" | "warning" | "danger" | "info";
    message: string;
  }[];
  topHolders: HolderInfo[];
};

export type HolderInfo = {
  address: string;
  count: string;
  percent: number;
  isContract: boolean;
  label?: string;
};

export type AnalysisError = {
  error: string;
  code: "INVALID_ADDRESS" | "NOT_VERIFIED" | "NOT_FOUND" | "API_ERROR" | "RATE_LIMITED";
};
