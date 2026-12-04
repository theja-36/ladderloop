import { cn } from "@reactive-resume/utils/style";

// A flat starburst: twelve points on a 40 grid.
const POINTS = 12;
const BURST = Array.from({ length: POINTS * 2 }, (_, index) => {
	const angle = (index / (POINTS * 2)) * Math.PI * 2 - Math.PI / 2;
	const radius = index % 2 === 0 ? 17.5 : 14;
	return `${(20 + Math.cos(angle) * radius).toFixed(2)} ${(20 + Math.sin(angle) * radius).toFixed(2)}`;
});
const BURST_PATH = `M${BURST.join(" L")} Z`;

type WaxSealProps = {
	/** Rendered size in pixels. */
	size?: number;
	className?: string;
};

/**
 * The small coral sticker a letter wears in the library: a flat burst with an ink outline, an offset shadow and an
 * envelope flap drawn on it. Its inks are fixed: it sits on white paper in both themes. Decorative.
 */
export function WaxSeal({ size = 28, className }: WaxSealProps) {
	return (
		<svg
			aria-hidden="true"
			data-slot="wax-seal"
			viewBox="0 0 40 40"
			width={size}
			height={size}
			className={cn("pointer-events-none shrink-0", className)}
		>
			<path
				d={BURST_PATH}
				transform="translate(1.6 1.6)"
				fill="var(--c-shadow)"
				stroke="var(--c-shadow)"
				strokeWidth="1.8"
				strokeLinejoin="round"
			/>
			<path d={BURST_PATH} fill="var(--c-coral)" stroke="var(--c-ink)" strokeWidth="1.8" strokeLinejoin="round" />
			{/* The mark: an envelope's flap. */}
			<path
				d="M13.5 16.5 L20 21.5 L26.5 16.5 M13.5 16.5 V24.5 H26.5 V16.5 Z"
				fill="var(--c-white)"
				stroke="var(--c-ink)"
				strokeWidth="1.6"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}
