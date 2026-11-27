import type { ChainConfig } from "@/lib/types";

export default function ChainIcon({
    chain,
    size = 16,
}: {
    chain: ChainConfig;
    size?: number;
}) {
    if (chain.iconSrc) {
        return (
            <img
                src={chain.iconSrc}
                alt={`${chain.name} logo`}
                width={size}
                height={size}
                className="inline-block rounded-sm object-contain"
                style={{ width: size, height: size }}
            />
        );
    }
    return <span>{chain.icon}</span>;
}
