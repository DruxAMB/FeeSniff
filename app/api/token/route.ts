import { NextResponse } from "next/server";

const CA = "0xc672b8804dd295d32b18400328616f231fb23a28"; // $SNIFF on Robinhood Chain
const CHAIN_ID = "robinhood";
const BUY_LINK = "https://ponsfamily.com/profile/sniff";

export async function GET() {
    try {
        const response = await fetch(
            `https://api.geckoterminal.com/api/v2/networks/${CHAIN_ID}/tokens/${CA}`,
            { next: { revalidate: 60 } }
        );

        if (response.ok) {
            const data = await response.json();
            const attr = data.data?.attributes;

            if (attr) {
                return NextResponse.json({
                    symbol: `$${attr.symbol?.toUpperCase() || "SNIFF"}`,
                    marketCap: formatMarketCap(parseFloat(attr.fdv_usd || "0")),
                    buyLink: BUY_LINK,
                    contract: CA
                });
            }
        }

        // Fallback for API failure
        return NextResponse.json({
            symbol: "$SNIFF",
            marketCap: "...",
            buyLink: BUY_LINK,
            contract: CA
        });
    } catch (error) {
        console.error("[API] Token fetch error:", error);
        return NextResponse.json({ error: "Failed to fetch token data" }, { status: 500 });
    }
}

function formatMarketCap(value: number): string {
    if (value === 0) return "...";
    if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
    if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
    if (value >= 1_000) return `$${(value / 1_000).toFixed(2)}K`;
    return `$${value.toFixed(0)}`;
}
