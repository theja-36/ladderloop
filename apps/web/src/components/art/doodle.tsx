import type { DrawingName } from "./drawings";
import type { CSSProperties } from "react";
import { cn } from "@reactive-resume/utils/style";
import { DrawingLayers, drawings } from "./drawings";

/** Every spot illustration. The first ten keep the names of the watercolour doodles they replaced. */
export const doodleNames = Object.keys(drawings) as DrawingName[];

export type DoodleName = DrawingName;

type DoodleProps = {
	name: DoodleName;
	/** The width it is drawn at in CSS pixels. Drawings are square. */
	width: number;
	className?: string;
	style?: CSSProperties;
	/** Kept for call sites that mark the first screen; an inline drawing needs no loading hint. */
	eager?: boolean;
	/** One small idle motion. Off under reduced motion. */
	motion?: "bob" | "land" | "none";
};

/**
 * A flat comic spot illustration: a thick ink outline, flat fills from the palette and a small offset shadow, drawn as
 * inline SVG so it follows the theme. Decorative, so it is hidden from assistive tech and never takes the pointer.
 */
export function Doodle({ name, width, className, style, motion = "none" }: DoodleProps) {
	return (
		<svg
			viewBox="0 0 100 100"
			width={width}
			height={width}
			aria-hidden="true"
			focusable="false"
			data-slot="doodle"
			data-name={name}
			className={cn(
				"pointer-events-none shrink-0 overflow-visible select-none",
				motion === "bob" && "art-bob",
				motion === "land" && "art-land",
				className,
			)}
			style={{ width, height: width, ...style }}
		>
			<DrawingLayers name={name} />
		</svg>
	);
}
