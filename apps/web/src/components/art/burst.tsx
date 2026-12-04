import type { ReactNode } from "react";
import { cn } from "@reactive-resume/utils/style";

type BurstProps = {
	/** The short word or number on it ("New", "Offer"). Keep it to a few characters. */
	children: ReactNode;
	/** Rendered size in pixels. */
	size?: number;
	className?: string;
};

const POINTS = 14;
const path =
	Array.from({ length: POINTS * 2 }, (_, index) => {
		const radius = index % 2 === 0 ? 47 : 37;
		const angle = (Math.PI * index) / POINTS - Math.PI / 2;
		return `${index === 0 ? "M" : "L"}${(50 + radius * Math.cos(angle)).toFixed(1)} ${(50 + radius * Math.sin(angle)).toFixed(1)}`;
	}).join("") + "Z";

/**
 * A starburst badge for offers and wins: a yellow burst with an ink outline and offset shadow, a word on it, tilted a
 * little. Decorative on its own; whatever it announces is also said in words.
 */
export function Burst({ children, size = 56, className }: BurstProps) {
	return (
		<span
			data-slot="burst"
			className={cn(
				"art-land relative inline-grid shrink-0 -rotate-6 place-items-center text-on-accent select-none",
				className,
			)}
			style={{ width: size, height: size }}
		>
			<svg
				viewBox="0 0 100 100"
				aria-hidden="true"
				focusable="false"
				className="absolute inset-0 size-full overflow-visible"
			>
				<path
					d={path}
					transform="translate(3 3)"
					fill="var(--c-shadow)"
					stroke="var(--c-shadow)"
					strokeWidth="3"
					strokeLinejoin="round"
				/>
				<path d={path} fill="var(--c-yellow)" stroke="var(--outline)" strokeWidth="3" strokeLinejoin="round" />
			</svg>
			<span
				className="relative font-display font-bold tracking-tight"
				style={{ fontSize: Math.max(10, Math.round(size * 0.24)) }}
			>
				{children}
			</span>
		</span>
	);
}
