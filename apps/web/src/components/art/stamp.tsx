import type { ReactNode } from "react";
import { stickerFill, STICKER_INK } from "@reactive-resume/utils/stamp";
import { cn } from "@reactive-resume/utils/style";

type StampProps = {
	/** What the sticker is for (an employer's name): picks the pastel. */
	seed: string;
	/** What is printed on it, usually a monogram. */
	children: ReactNode;
	/** Rendered size in pixels. */
	size?: number;
	/** Tilted a little, as if stuck on by hand. */
	tilt?: boolean;
	className?: string;
};

/**
 * The employer sticker avatar: a rounded square with an ink outline, a hard offset shadow and a flat pastel fill
 * chosen by hashing the name, with ink lettering. Employers, countries and sent documents wear one. Decorative; the
 * text beside it names the employer.
 */
export function Stamp({ seed, children, size = 40, tilt = false, className }: StampProps) {
	const offset = size >= 48 ? 3 : 2;
	return (
		<span
			aria-hidden="true"
			data-slot="stamp"
			className={cn(
				"relative inline-grid shrink-0 place-items-center border-[1.5px] border-outline select-none",
				tilt && "-rotate-3",
				className,
			)}
			style={{
				width: size,
				height: size,
				borderRadius: Math.round(size * 0.28),
				background: stickerFill(seed),
				color: STICKER_INK,
				boxShadow: `${offset}px ${offset}px 0 var(--sticker)`,
			}}
		>
			<span
				className="font-display leading-none font-bold tracking-[-0.01em]"
				style={{ fontSize: Math.max(10, Math.round(size * 0.38)) }}
			>
				{children}
			</span>
		</span>
	);
}
