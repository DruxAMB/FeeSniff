// Canvas-rendered share card for the analysis result: 1600x900 PNG that
// matches the site's dark aesthetic. Used by the Download button on the
// results card so users can post the numbers as an image.

import type { AnalysisResult, ChainConfig } from "./types";

function truncAddr(addr: string): string {
  return addr ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : "";
}

function fmtNum(val: string | number): string {
  const num = typeof val === "string" ? parseFloat(val) : val;
  if (isNaN(num)) return "0";
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(2)}K`;
  if (num !== 0 && num < 0.0001) return num.toExponential(2);
  return num.toFixed(4);
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function platformLabel(result: AnalysisResult): string {
  if (result.platform === "pons") return `PONS ${result.subPlatform === "v2" ? "V2" : "V1"}`;
  if (result.platform === "orynth") return "ORYNTH";
  if (result.platform === "clanker") return "CLANKER";
  if (result.platform === "bankr") return "BANKR";
  if (result.platform === "wow") return "WOW";
  return "";
}

export async function downloadShareCard(result: AnalysisResult, chain?: ChainConfig) {
  const W = 1600, H = 900;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  const BG = "#0a0a0b";
  const CARD = "#121214";
  const BORDER = "#26262a";
  const TEXT = "#fafafa";
  const MUTED = "#8a8a92";
  const GREEN = "#22c55e";

  // background
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);

  // main card
  ctx.fillStyle = CARD;
  rr(ctx, 60, 60, W - 120, H - 120, 28);
  ctx.fill();
  ctx.strokeStyle = BORDER;
  ctx.lineWidth = 2;
  ctx.stroke();

  const pad = 110;
  let y = 140;

  // brand row: nosey + wordmark
  try {
    const logo = await loadImg("/nosey.png");
    ctx.drawImage(logo, pad, y - 40, 56, 62);
  } catch { }
  ctx.fillStyle = TEXT;
  ctx.font = "700 34px Inter, system-ui, sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillText("tokenSniff", pad + 76, y - 8);

  // platform badge top-right
  const plat = platformLabel(result);
  if (plat) {
    ctx.font = "800 20px Inter, system-ui, sans-serif";
    const tw = ctx.measureText(plat).width;
    ctx.fillStyle = "rgba(34, 197, 94, 0.12)";
    rr(ctx, W - pad - tw - 44, y - 44, tw + 44, 48, 12);
    ctx.fill();
    ctx.fillStyle = GREEN;
    ctx.fillText(plat + " SNIFFED", W - pad - tw - 22, y - 18);
  }

  y += 90;

  // token name + symbol
  ctx.fillStyle = MUTED;
  ctx.font = "700 20px Inter, system-ui, sans-serif";
  ctx.fillText(`SNIFFED ${(result.token.symbol || "").toUpperCase()} ON ${chain?.name.toUpperCase() || "CHAIN"}`, pad, y);
  y += 58;
  ctx.fillStyle = TEXT;
  ctx.font = "800 56px Inter, system-ui, sans-serif";
  const nameText = result.token.name.length > 24 ? result.token.name.slice(0, 24) + "…" : result.token.name;
  ctx.fillText(`$${result.token.symbol}`, pad, y);
  const symW = ctx.measureText(`$${result.token.symbol}`).width;
  ctx.fillStyle = MUTED;
  ctx.font = "500 26px Inter, system-ui, sans-serif";
  ctx.fillText(nameText, pad + symW + 20, y + 4);

  y += 90;

  // stat cards row: CLAIMED | UNCLAIMED (quote asset wins for non-ETH pairs)
  const claimedVal = result.feeIncome.quoteAsset && parseFloat(result.feeIncome.quoteAsset.claimed) > 0
    ? `${fmtNum(result.feeIncome.quoteAsset.claimed)} ${result.feeIncome.quoteAsset.symbol}`
    : `${fmtNum(result.feeIncome.totalEth)} ${chain?.nativeSymbol || "ETH"}`;
  const unclaimedVal = result.feeIncome.quoteAsset && parseFloat(result.feeIncome.quoteAsset.unclaimed) > 0
    ? `${fmtNum(result.feeIncome.quoteAsset.unclaimed)} ${result.feeIncome.quoteAsset.symbol}`
    : `${fmtNum(result.feeIncome.unclaimedEth || "0")} ${chain?.nativeSymbol || "ETH"}`;
  const statW = (W - pad * 2 - 24) / 2;
  for (const [i, item] of [
    { label: "CREATOR FEES CLAIMED", value: claimedVal, accent: TEXT },
    { label: "STILL UNCLAIMED", value: unclaimedVal, accent: GREEN },
  ].entries()) {
    const x = pad + i * (statW + 24);
    ctx.fillStyle = "rgba(255,255,255,0.03)";
    rr(ctx, x, y, statW, 150, 18);
    ctx.fill();
    ctx.strokeStyle = BORDER;
    ctx.stroke();
    ctx.fillStyle = MUTED;
    ctx.font = "700 15px Inter, system-ui, sans-serif";
    ctx.fillText(item.label, x + 28, y + 44);
    ctx.fillStyle = item.accent;
    ctx.font = "800 44px Inter, system-ui, sans-serif";
    ctx.fillText(item.value, x + 28, y + 106);
  }

  y += 190;

  // meta row: claims / launched / holders / take
  const metas: string[] = [];
  if (result.feeIncome.txCount > 0) metas.push(`${result.feeIncome.txCount} claims`);
  if (result.token.deployedAt) {
    const d = new Date(result.token.deployedAt);
    metas.push(`launched ${d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`);
  }
  if (result.holdersCount != null) metas.push(`${result.holdersCount.toLocaleString()} holders`);
  if (result.creatorTakePct != null) metas.push(`creator takes ~${result.creatorTakePct.toFixed(2).replace(/\.?0+$/, "")}% / trade`);

  ctx.font = "600 21px Inter, system-ui, sans-serif";
  let mx = pad;
  for (const m of metas) {
    ctx.fillStyle = TEXT;
    ctx.fillText(m, mx, y);
    mx += ctx.measureText(m).width + 14;
    ctx.fillStyle = MUTED;
    ctx.fillText("·", mx - 10, y);
    mx += 24;
  }

  y += 80;

  // wallets row
  ctx.fillStyle = MUTED;
  ctx.font = "600 18px 'Geist Mono', ui-monospace, monospace";
  if (result.creatorAddress) {
    ctx.fillText(`creator ${truncAddr(result.creatorAddress)}`, pad, y);
  }
  if (result.feeWallets[0]) {
    const fw = `fees -> ${truncAddr(result.feeWallets[0].address)}`;
    const w = ctx.measureText(fw).width;
    ctx.fillText(fw, W - pad - w, y);
  }

  // footer
  ctx.fillStyle = MUTED;
  ctx.font = "700 20px Inter, system-ui, sans-serif";
  const footer = "tokensniff.fun";
  const fw2 = ctx.measureText(footer).width;
  ctx.fillText(footer, (W - fw2) / 2, H - 110);
  ctx.fillStyle = "rgba(255,255,255,0.15)";
  ctx.font = "500 15px Inter, system-ui, sans-serif";
  const sub = "paste any contract. see the money.";
  const sw = ctx.measureText(sub).width;
  ctx.fillText(sub, (W - sw) / 2, H - 82);

  // download
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${result.token.symbol || "token"}-sniffed.png`;
  a.click();
  URL.revokeObjectURL(url);
}
