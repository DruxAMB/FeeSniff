import Image from "next/image";
import AirdropWallets from "@/components/AirdropWallets";

export const metadata = {
  title: "$SNIFF Tokenomics - TokenSniff",
  description: "$SNIFF tokenomics: supply, distribution, creator fees and buybacks on Robinhood Chain.",
};

const TIERS = [
  { range: "1 - 10", share: "33.1%" },
  { range: "11 - 20", share: "22.1%" },
  { range: "21 - 30", share: "16.6%" },
  { range: "31 - 40", share: "11.0%" },
  { range: "41 - 50", share: "8.3%" },
  { range: "51+", share: "8.8%" },
];

// Each burn round: amount burned + its on-chain transaction. Newest last.
const BURNS = [
  { n: 1, amount: "2,500,000", tx: "0xb67aa6856ffa56d97e092911e862e5b337c3eb8bc6d335d6f7c4457130c79bd4" },
];

function Card({ title, children, className = "" }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`glass-card p-6 ${className}`}>
      {title && (
        <p className="text-[10px] uppercase tracking-widest font-black mb-4" style={{ color: "var(--text-muted)" }}>
          {title}
        </p>
      )}
      {children}
    </div>
  );
}

export default function TokenomicsPage() {
  return (
    <div className="min-h-screen flex flex-col items-center px-4 pt-32 pb-16 max-w-3xl mx-auto w-full">
      {/* Hero */}
      <div className="flex items-center gap-3 mb-3">
        <Image src="/nosey.png" width={44} height={44} alt="SNIFF" className="rounded-xl" />
        <h1 className="text-3xl font-bold" style={{ color: "var(--text-primary)" }}>
          $SNIFF Tokenomics
        </h1>
      </div>
      <p className="text-sm mb-10 text-center" style={{ color: "var(--text-secondary)" }}>
        Relaunching on <span className="font-semibold">Robinhood Chain</span> via{" "}
        <a
          href="https://ponsfamily.com/profile/sniff"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold underline underline-offset-2"
          style={{ color: "var(--text-primary)" }}
        >
          @sniff
        </a>{" "}
        on pons
      </p>

      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full mb-8">
        {[
          { label: "Supply", value: "997,500,000", sub: "2.5M burned, no mint" },
          { label: "Chain", value: "Robinhood", sub: "chain id 4663" },
          { label: "Liquidity", value: "Locked", sub: "in the protocol" },
          { label: "Team mint", value: "None", sub: "100% to market" },
        ].map((s) => (
          <div key={s.label} className="glass-card p-4 text-center">
            <p className="text-[9px] uppercase tracking-widest font-black mb-1" style={{ color: "var(--text-muted)" }}>{s.label}</p>
            <p className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>{s.value}</p>
            <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>{s.sub}</p>
          </div>
        ))}
      </div>

      {/* The relaunch */}
      <Card title="The relaunch">
        <div className="space-y-3 text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          <p>
            $SNIFF launched on Base in February 2026 and went quiet. Snipers took what was left of it.
            Rather than pretend that never happened, we're starting clean on Robinhood Chain.
          </p>
          <p>
            On pons, the entire supply enters the market through the launch, paired with ETH.
            There is no pre-minted team allocation and no private sale. What the team holds is
            what it buys at launch, like everyone else. The legacy Base token is just that. Legacy.
          </p>
          <div className="flex justify-between items-center py-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
            <span>Team wallet burned to date</span>
            <span className="font-bold" style={{ color: "var(--text-primary)" }}>2,500,000 $SNIFF</span>
          </div>
          <div className="space-y-1">
            {BURNS.map((b) => (
              <div key={b.n} className="flex justify-between items-center text-[10px] font-mono">
                <span style={{ color: "var(--text-muted)" }}>Burn No. {b.n}</span>
                <a
                  href={`https://robinhoodchain.blockscout.com/tx/${b.tx}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-2"
                  style={{ color: "var(--text-primary)" }}
                >
                  {b.amount} · {b.tx.slice(0, 10)}...{b.tx.slice(-6)}
                </a>
              </div>
            ))}
          </div>
          <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>
            Burned on chain from tokens the team bought at launch, in numbered rounds at random
            times. Each round links to its on-chain transaction above. The tally updates after
            every round.
          </p>
        </div>
      </Card>

      {/* Creator fees & buybacks */}
      <Card title="Creator fees & buybacks" className="mt-6">
        <div className="space-y-3 text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          <div className="flex justify-between items-center py-2 border-b" style={{ borderColor: "var(--border-subtle)" }}>
            <span>Trade fee</span>
            <span className="font-bold" style={{ color: "var(--text-primary)" }}>1%</span>
          </div>
          <div className="flex justify-between items-center py-2 border-b" style={{ borderColor: "var(--border-subtle)" }}>
            <span>Creator tax</span>
            <span className="font-bold" style={{ color: "var(--text-primary)" }}>3.6%</span>
          </div>
          <div className="flex justify-between items-center py-2 border-b" style={{ borderColor: "var(--border-subtle)" }}>
            <span>Creator share of trade fee</span>
            <span className="font-bold" style={{ color: "var(--text-primary)" }}>70%</span>
          </div>
          <div className="flex justify-between items-center py-2" style={{ borderColor: "var(--border-subtle)" }}>
            <span>Protocol share of trade fee</span>
            <span className="font-bold" style={{ color: "var(--text-primary)" }}>30%</span>
          </div>
          <p className="pt-1 text-[10px]" style={{ color: "var(--text-muted)" }}>
            Trades pay the 1% protocol fee plus the 3.6% creator tax. All of the creator tax goes
            to the team; the trade fee splits 70/30 between the team and the pons protocol.
            Creator earnings are paid in ETH, the pair asset.
          </p>
          <p className="pt-2">
            A share of creator fee earnings is used to buy $SNIFF back from the market. It's a
            treasury decision, not a promise to holders, and it can change or stop. Buyback
            rounds are posted publicly when they happen.
          </p>
        </div>
      </Card>

      {/* Airdrop */}
      <Card title="Early holder airdrop" className="mt-6">
        <div className="space-y-4 text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          <p>
            Everyone who held $SNIFF on Base when the snapshot was taken can claim new $SNIFF on
            Robinhood Chain. <span className="font-semibold" style={{ color: "var(--text-primary)" }}>66 wallets</span>, split
            into tiers by how early you were. The allocation is funded by the team, not the
            supply. The claim window closes <span className="font-semibold" style={{ color: "var(--text-primary)" }}>Feb 3, 2027</span>;
            whatever is unclaimed goes back to the community treasury.
          </p>

          <div className="flex justify-between items-center py-2 border-y" style={{ borderColor: "var(--border-subtle)" }}>
            <span>Airdrop pool (funded on chain)</span>
            <span className="font-bold" style={{ color: "var(--text-primary)" }}>3,000,000 $SNIFF</span>
          </div>

          <div className="rounded-xl border overflow-hidden" style={{ borderColor: "var(--border-subtle)" }}>
            <div className="grid grid-cols-2 text-[10px] uppercase tracking-widest font-black px-4 py-2" style={{ color: "var(--text-muted)", background: "var(--bg-secondary)" }}>
              <span>Holder rank</span>
              <span className="text-right">Share of airdrop</span>
            </div>
            {TIERS.map((t, i) => (
              <div key={t.range} className="grid grid-cols-2 px-4 py-2 text-xs border-t" style={{ borderColor: "var(--border-subtle)", background: i % 2 ? "var(--bg-secondary)" : "transparent" }}>
                <span className="font-mono" style={{ color: "var(--text-primary)" }}>{t.range}</span>
                <span className="text-right font-bold" style={{ color: "var(--text-primary)" }}>{t.share}</span>
              </div>
            ))}
          </div>

          <AirdropWallets />

          <div className="flex justify-center pt-1">
            <a
              href="/claim"
              className="px-8 py-3.5 rounded-xl font-semibold text-sm transition-opacity hover:opacity-90 cursor-pointer"
              style={{ background: "var(--text-primary)", color: "var(--bg-primary)" }}
            >
              Check eligibility & claim
            </a>
          </div>
        </div>
      </Card>

      {/* Contracts */}
      <Card title="Contracts" className="mt-6">
        <div className="space-y-3 text-xs" style={{ color: "var(--text-secondary)" }}>
          <div>
            <p className="text-[10px] uppercase tracking-widest font-black mb-1" style={{ color: "var(--text-muted)" }}>Legacy $SNIFF (Base)</p>
            <p className="font-mono break-all" style={{ color: "var(--text-primary)" }}>0x1e59A76e58E07e988d97aa7d89Eb15dc4BF18b07</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-widest font-black mb-1" style={{ color: "var(--text-muted)" }}>New $SNIFF (Robinhood Chain)</p>
            <a
              href="https://robinhoodchain.blockscout.com/token/0xc672b8804dd295d32b18400328616f231fb23a28"
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono break-all underline underline-offset-2"
              style={{ color: "var(--text-primary)" }}
            >
              0xc672b8804dd295d32b18400328616f231fb23a28
            </a>
            <p className="mt-2" style={{ color: "var(--text-muted)" }}>
              Launched on pons from our official profile{" "}
              <a
                href="https://ponsfamily.com/profile/sniff"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold underline underline-offset-2"
                style={{ color: "var(--text-primary)" }}
              >
                @sniff
              </a>
              . Anything not launched from @sniff is fake.
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-widest font-black mb-1" style={{ color: "var(--text-muted)" }}>Airdrop claim (Robinhood Chain)</p>
            <a
              href="https://robinhoodchain.blockscout.com/address/0xDCB0F5C4304491C2f8B43451731f8fF1580f3678"
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono break-all underline underline-offset-2"
              style={{ color: "var(--text-primary)" }}
            >
              0xDCB0F5C4304491C2f8B43451731f8fF1580f3678
            </a>
            <p className="mt-2" style={{ color: "var(--text-muted)" }}>
              Holds the funded 3,000,000 $SNIFF pool. Claims verify a merkle proof on chain and
              close Feb 3, 2027; unclaimed tokens sweep back to the treasury after that.
            </p>
          </div>
        </div>
      </Card>

      <p className="text-[10px] mt-10 text-center leading-relaxed" style={{ color: "var(--text-muted)" }}>
        $SNIFF is a community and utility token for tokenSniff. It is not a share in the product,
        and holding it gives no right to revenue or profits. Nothing here is financial advice.
      </p>
    </div>
  );
}
