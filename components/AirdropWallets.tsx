"use client";

import { useState, useEffect } from "react";

type Row = { index: number; address: string; amount: number };

export default function AirdropWallets() {
    const [rows, setRows] = useState<Row[] | null>(null);

    useEffect(() => {
        fetch("/airdrop-merkle.json")
            .then((r) => r.json())
            .then((d) => {
                const list: Row[] = Object.entries(d.claims)
                    .map(([address, c]: [string, any]) => ({
                        index: c.index,
                        address,
                        amount: parseFloat(c.amountFormatted),
                    }))
                    .sort((a, b) => a.index - b.index);
                setRows(list);
            })
            .catch(() => setRows([]));
    }, []);

    return (
        <details className="rounded-xl border overflow-hidden group" style={{ borderColor: "var(--border-subtle)" }}>
            <summary
                className="flex justify-between items-center px-4 py-2.5 text-[10px] uppercase tracking-widest font-black cursor-pointer select-none list-none"
                style={{ color: "var(--text-muted)", background: "var(--bg-secondary)" }}
            >
                <span>Eligible wallets{rows ? ` (${rows.length})` : ""}</span>
                <span className="group-open:rotate-180 transition-transform">&#9662;</span>
            </summary>
            <div className="max-h-64 overflow-y-auto">
                {rows === null ? (
                    <p className="px-4 py-3 text-[10px] animate-pulse" style={{ color: "var(--text-muted)" }}>Loading...</p>
                ) : rows.length === 0 ? (
                    <p className="px-4 py-3 text-[10px]" style={{ color: "var(--text-muted)" }}>List unavailable.</p>
                ) : (
                    rows.map((r, i) => (
                        <div
                            key={r.address}
                            className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-2 px-4 py-1.5 text-[11px] border-t"
                            style={{ borderColor: "var(--border-subtle)", background: i % 2 ? "var(--bg-secondary)" : "transparent" }}
                        >
                            <span className="font-mono" style={{ color: "var(--text-muted)" }}>#{r.index + 1}</span>
                            <a
                                href={`https://robinhoodchain.blockscout.com/address/${r.address}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-mono truncate underline underline-offset-2 decoration-transparent hover:decoration-current"
                                style={{ color: "var(--text-primary)" }}
                            >
                                {r.address}
                            </a>
                            <span className="font-bold font-mono" style={{ color: "var(--text-primary)" }}>
                                {r.amount.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                            </span>
                        </div>
                    ))
                )}
            </div>
        </details>
    );
}
