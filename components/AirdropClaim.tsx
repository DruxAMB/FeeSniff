"use client";

import { useState, useEffect, useCallback } from "react";
import { Check, GiftIcon } from "lucide-react";
import Image from "next/image";
import ReactConfetti from "react-confetti";
import { useWindowSize } from "react-use";
import { useWallet } from "@/lib/useWallet";
import {
  loadAirdropData,
  findClaim,
  getAirdropContract,
  getAirdropContractReadOnly,
  AIRDROP_CONTRACT,
  type AirdropEntry,
} from "@/lib/airdrop";

type TxStatus = "idle" | "pending" | "confirming" | "success" | "error";

export default function AirdropClaim() {
  const { width, height } = useWindowSize();
  const { address, isConnected, isOnRobinhood, signer, connect, isConnecting, switchToRobinhood, openAccountModal } = useWallet();

  const [entry, setEntry] = useState<AirdropEntry | null | undefined>(undefined); // undefined = loading, null = ineligible
  const [alreadyClaimed, setAlreadyClaimed] = useState(false);
  const [deadline, setDeadline] = useState<number>(0);
  const [txStatus, setTxStatus] = useState<TxStatus>("idle");
  const [txError, setTxError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const refresh = useCallback(async () => {
    try {
      const data = await loadAirdropData();
      const contract = getAirdropContractReadOnly();
      const dl = await contract.claimDeadline().catch(() => 0n);
      setDeadline(Number(dl));

      if (!address) {
        setEntry(undefined);
        setAlreadyClaimed(false);
        return;
      }
      const found = findClaim(data, address);
      setEntry(found);
      if (found) {
        const claimed = await contract.isClaimed(found.index).catch(() => false);
        setAlreadyClaimed(claimed);
      } else {
        setAlreadyClaimed(false);
      }
    } catch (err) {
      console.error("airdrop load failed:", err);
      setEntry(null);
    }
  }, [address]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const expired = deadline > 0 && Date.now() / 1000 > deadline;
  const deadlineDate = deadline ? new Date(deadline * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : null;

  const handleClaim = async () => {
    if (!signer || !address || !entry) return;
    try {
      setTxStatus("pending");
      setTxError(null);
      const contract = getAirdropContract(signer);
      const tx = await contract.claim(entry.index, address, entry.amount, entry.proof);
      setTxStatus("confirming");
      await tx.wait();
      setTxStatus("success");
      setAlreadyClaimed(true);
    } catch (err: any) {
      setTxStatus("error");
      setTxError(err.reason || err.shortMessage || err.message || "Transaction failed");
    }
  };

  const shareToX = () => {
    const text = encodeURIComponent(`I just claimed my new $SNIFF on Robinhood Chain!👃🏽\n\nEarly holders got paid. See what token creators earn @tokensniff`);
    window.open(`https://x.com/intent/tweet?text=${text}`, "_blank");
  };

  if (!mounted) return null;

  const busy = txStatus === "pending" || txStatus === "confirming";

  return (
    <div className="min-h-screen flex items-center justify-center p-4 pt-28">
      {txStatus === "success" && (
        <div className="fixed inset-0 z-50 pointer-events-none">
          <ReactConfetti width={width} height={height} recycle={false} numberOfPieces={400} gravity={0.15} />
        </div>
      )}

      <div
        className="relative w-full max-w-sm overflow-hidden flex flex-col items-center p-8 border border-b-8"
        style={{
          background: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
          borderRadius: "32px",
          boxShadow: "0 24px 50px rgba(0,0,0,0.1)",
        }}
      >
        {txStatus === "success" || alreadyClaimed && txStatus !== "idle" ? (
          /* ────── Claimed / Success ────── */
          <div className="flex flex-col items-center w-full justify-center mt-6 mb-4 text-center">
            <div className="w-24 h-24 rounded-full flex items-center justify-center mb-6" style={{ background: "#22c55e" }}>
              <Check className="w-12 h-12 text-white" strokeWidth={3} />
            </div>
            <h2 className="text-xl font-bold mb-4" style={{ color: "var(--text-primary)" }}>
              {txStatus === "success" ? "Claim Successful" : "Already Claimed"}
            </h2>
            <p className="text-xs px-4 mb-auto" style={{ color: "var(--text-secondary)" }}>
              {entry ? `${Number(entry.amountFormatted).toLocaleString()} $SNIFF ${txStatus === "success" ? "sent to your wallet" : "was already claimed"} on Robinhood Chain.` : ""}
            </p>
            {txStatus === "success" && (
              <button
                onClick={shareToX}
                className="w-full max-w-[200px] mt-10 py-3.5 rounded-xl font-semibold transition-opacity hover:opacity-90 cursor-pointer"
                style={{ background: "var(--text-primary)", color: "var(--bg-primary)" }}
              >
                Share
              </button>
            )}
          </div>
        ) : (
          /* ────── Claim State ────── */
          <div className="flex flex-col items-center w-full mt-2 text-center">
            <div className="relative w-36 h-36 mb-6 rounded-full border border-dashed p-2 flex items-center justify-center" style={{ borderColor: "var(--border-subtle)" }}>
              <div className="absolute inset-0 rounded-full border m-4" style={{ borderColor: "var(--border-strong)", opacity: 0.2 }} />
              <Image src="/nosey.png" width={100} height={100} alt="SNIFF" className="rounded-full relative z-10" />
              <div className="absolute -top-1 -right-1 z-20 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full shadow-lg border-2" style={{ background: "var(--text-primary)", color: "var(--bg-primary)", borderColor: "var(--bg-primary)" }}>
                <GiftIcon className="w-3.5 h-3.5" />
              </div>
            </div>

            <h2 className="text-2xl font-bold mb-2" style={{ color: "var(--text-primary)" }}>
              $SNIFF Airdrop
            </h2>
            <p className="text-xs px-2 mb-4" style={{ color: "var(--text-muted)" }}>
              For early Base holders. Claim your new $SNIFF on Robinhood Chain{deadlineDate ? ` until ${deadlineDate}` : ""}.
            </p>

            {isConnected && address && (
              <button
                onClick={openAccountModal}
                className="mb-4 px-3 py-1.5 rounded-lg text-[10px] font-mono transition-opacity opacity-60 hover:opacity-100 cursor-pointer border"
                style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
              >
                {address.slice(0, 6)}...{address.slice(-4)} · switch wallet
              </button>
            )}

            {!isConnected ? (
              <button
                onClick={connect}
                disabled={isConnecting}
                className="w-full max-w-[240px] py-3.5 rounded-xl font-semibold transition-opacity hover:opacity-90 cursor-pointer disabled:opacity-50"
                style={{ background: "var(--text-primary)", color: "var(--bg-primary)" }}
              >
                {isConnecting ? "Connecting..." : "Connect Wallet"}
              </button>
            ) : entry === undefined ? (
              <p className="text-sm animate-pulse" style={{ color: "var(--text-muted)" }}>Checking eligibility...</p>
            ) : entry === null ? (
              <div className="w-full bg-black/5 dark:bg-white/5 rounded-2xl p-4 border" style={{ borderColor: "var(--border-subtle)" }}>
                <p className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>Not in the snapshot</p>
                <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
                  This wallet isn't on the early-holders list. Try the wallet you held $SNIFF with on Base.
                </p>
              </div>
            ) : expired ? (
              <div className="w-full bg-black/5 dark:bg-white/5 rounded-2xl p-4 border" style={{ borderColor: "var(--border-subtle)" }}>
                <p className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>Claim window ended</p>
                <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>The 9-week claim period closed on {deadlineDate}.</p>
              </div>
            ) : alreadyClaimed ? (
              <div className="w-full bg-black/5 dark:bg-white/5 rounded-2xl p-4 border" style={{ borderColor: "var(--border-subtle)" }}>
                <div className="flex items-center justify-center gap-2">
                  <Check className="w-4 h-4" style={{ color: "#22c55e" }} />
                  <p className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>Already claimed</p>
                </div>
                <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
                  {Number(entry.amountFormatted).toLocaleString()} $SNIFF claimed from this wallet.
                </p>
              </div>
            ) : (
              <>
                <div className="w-full bg-black/5 dark:bg-white/5 rounded-2xl p-4 border mb-4" style={{ borderColor: "var(--border-subtle)" }}>
                  <p className="text-[10px] uppercase tracking-wider font-bold" style={{ color: "var(--text-muted)" }}>Your allocation</p>
                  <p className="text-2xl font-bold mt-1" style={{ color: "var(--text-primary)" }}>
                    {Number(entry.amountFormatted).toLocaleString()} <span className="text-sm" style={{ color: "var(--text-muted)" }}>$SNIFF</span>
                  </p>
                </div>

                {!isOnRobinhood ? (
                  <button
                    onClick={switchToRobinhood}
                    className="w-full max-w-[240px] py-3.5 rounded-xl font-semibold transition-opacity hover:opacity-90 cursor-pointer"
                    style={{ background: "var(--text-primary)", color: "var(--bg-primary)" }}
                  >
                    Switch to Robinhood
                  </button>
                ) : (
                  <button
                    onClick={handleClaim}
                    disabled={busy}
                    className="w-full max-w-[240px] py-3.5 rounded-xl font-semibold transition-opacity hover:opacity-90 cursor-pointer disabled:opacity-50"
                    style={{ background: "var(--text-primary)", color: "var(--bg-primary)" }}
                  >
                    {txStatus === "pending" ? "Confirm in wallet..." : txStatus === "confirming" ? "Claiming..." : "Claim $SNIFF"}
                  </button>
                )}
                <p className="text-[10px] mt-3" style={{ color: "var(--text-muted)" }}>
                  You'll need a little ETH on Robinhood for gas.
                </p>
              </>
            )}

            {txStatus === "error" && txError && (
              <p className="text-xs mt-4 px-4" style={{ color: "#ef4444" }}>{txError}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
