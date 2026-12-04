import type { ReactNode } from "react";

/**
 * Flat comic spot illustrations on a 100 × 100 grid: thick outline, flat fills from the comic palette, and a hard
 * offset shadow shape underneath. Every drawing is data (a list of shapes) so `Doodle` can paint the shadow layer and
 * the colour layer from the same shapes.
 */
const INK = "#14110d"; // interior detail lines: always drawn on a bright fill, so always dark
const OUTLINE = "var(--outline)";
const Y = "var(--c-yellow)";
const B = "var(--c-blue)";
const C = "var(--c-coral)";
const W = "var(--c-white)";

type Shape = {
	/** A path `d`, or a shape name with attributes. */
	d?: string;
	rect?: [x: number, y: number, w: number, h: number, r?: number];
	circle?: [cx: number, cy: number, r: number];
	fill: string;
	/** Stroke colour (the outline by default) and width (3 by default). */
	stroke?: string;
	sw?: number;
	/** Interior detail: drawn in the colour layer only, with no shadow. */
	detail?: boolean;
	evenodd?: boolean;
};

type Drawing = { shapes: Shape[]; transform?: string };

const star = (points: number, outer: number, inner: number, cx = 50, cy = 50) =>
	Array.from({ length: points * 2 }, (_, index) => {
		const radius = index % 2 === 0 ? outer : inner;
		const angle = (Math.PI * index) / points - Math.PI / 2;
		return `${(cx + radius * Math.cos(angle)).toFixed(1)} ${(cy + radius * Math.sin(angle)).toFixed(1)}`;
	})
		.map((point, index) => `${index === 0 ? "M" : "L"}${point}`)
		.join("") + "Z";

export const drawings = {
	ladder: {
		shapes: [
			{ rect: [24, 8, 13, 82, 5], fill: Y },
			{ rect: [61, 8, 13, 82, 5], fill: Y },
			{ rect: [37, 20, 24, 9, 2], fill: W },
			{ rect: [37, 43, 24, 9, 2], fill: W },
			{ rect: [37, 66, 24, 9, 2], fill: W },
		],
	},
	loop: {
		shapes: [
			{
				d: "M32 24H64A24 24 0 0 1 64 72H32A24 24 0 0 1 32 24ZM34 40H62A8 8 0 0 1 62 56H34A8 8 0 0 1 34 40Z",
				fill: Y,
				evenodd: true,
			},
			{ d: "M30 25V39M48 24V40M66 25V39", fill: "none", stroke: INK, sw: 4, detail: true },
		],
	},
	burst: {
		shapes: [{ d: star(12, 42, 32), fill: Y }],
	},
	bubble: {
		shapes: [
			{
				d: "M22 16H74A12 12 0 0 1 86 28V52A12 12 0 0 1 74 64H50L30 82L32 64H22A12 12 0 0 1 10 52V28A12 12 0 0 1 22 16Z",
				fill: W,
			},
			{ circle: [32, 40, 4], fill: INK, stroke: INK, sw: 1, detail: true },
			{ circle: [48, 40, 4], fill: INK, stroke: INK, sw: 1, detail: true },
			{ circle: [64, 40, 4], fill: INK, stroke: INK, sw: 1, detail: true },
		],
	},
	rocket: {
		shapes: [
			{ d: "M32 54L16 72L32 68Z", fill: C },
			{ d: "M64 54L80 72L64 68Z", fill: C },
			{ d: "M40 70L48 92L56 70Z", fill: Y },
			{ d: "M48 6C66 20 70 44 64 68H32C26 44 30 20 48 6Z", fill: W },
			{ circle: [48, 38, 8], fill: B },
			{ d: "M34 58H62", fill: "none", stroke: INK, sw: 3, detail: true },
		],
	},
	trophy: {
		shapes: [
			{ d: "M28 20H14C14 38 22 46 32 48", fill: "none", sw: 5 },
			{ d: "M68 20H82C82 38 74 46 64 48", fill: "none", sw: 5 },
			{ rect: [43, 56, 10, 16], fill: Y },
			{ rect: [28, 72, 40, 14, 4], fill: B },
			{ d: "M26 10H70V36A22 22 0 0 1 26 36Z", fill: Y },
			{ d: "M48 20L51 28L59 28L53 33L55 41L48 36L41 41L43 33L37 28L45 28Z", fill: W, stroke: INK, sw: 2, detail: true },
		],
	},
	"check-badge": {
		shapes: [
			{ d: star(10, 42, 36), fill: Y },
			{ d: "M31 50L43 62L67 36", fill: "none", stroke: INK, sw: 8, detail: true },
		],
	},
	curve: {
		shapes: [
			{ rect: [8, 14, 80, 68, 10], fill: W },
			{ d: "M20 28V68H78", fill: "none", stroke: INK, sw: 2.5, detail: true },
			{ d: "M24 62C34 62 38 44 50 46S66 32 76 30", fill: "none", stroke: B, sw: 5, detail: true },
			{ circle: [76, 30, 6], fill: C, detail: true },
		],
	},
	eraser: {
		transform: "rotate(-24 50 50)",
		shapes: [
			{ rect: [12, 32, 76, 36, 9], fill: W },
			{ d: "M21 32H44V68H21A9 9 0 0 1 12 59V41A9 9 0 0 1 21 32Z", fill: C },
			{ d: "M44 32V68", fill: "none", stroke: INK, sw: 3, detail: true },
		],
	},
	globe: {
		shapes: [
			{ rect: [34, 82, 28, 8, 3], fill: C },
			{ d: "M48 74V82", fill: "none", sw: 5 },
			{ circle: [48, 44, 34], fill: B },
			{ d: "M30 34C38 24 54 26 56 36C58 46 46 48 44 58C40 64 28 56 30 46Z", fill: Y, detail: true },
			{ d: "M48 10C34 24 34 64 48 78", fill: "none", stroke: INK, sw: 2.5, detail: true },
			{ d: "M48 10C62 24 62 64 48 78", fill: "none", stroke: INK, sw: 2.5, detail: true },
		],
	},
	jar: {
		shapes: [
			{ d: "M26 24H70V74A12 12 0 0 1 58 86H38A12 12 0 0 1 26 74Z", fill: W },
			{ rect: [22, 10, 52, 14, 4], fill: Y },
			{ circle: [39, 70, 8], fill: Y, detail: true },
			{ circle: [57, 72, 8], fill: Y, detail: true },
			{ circle: [48, 54, 8], fill: Y, detail: true },
		],
	},
	magnifier: {
		shapes: [
			{ d: "M62 62L84 84", fill: "none", stroke: OUTLINE, sw: 12 },
			{ circle: [40, 40, 29], fill: W },
			{ d: "M24 40A16 16 0 0 1 38 24", fill: "none", stroke: B, sw: 5, detail: true },
		],
	},
	note: {
		shapes: [
			{ d: "M14 10H82V58L58 84H14Z", fill: Y },
			{ d: "M58 84V66A4 4 0 0 1 62 62H82", fill: W },
			{ d: "M26 28H70M26 42H70M26 56H48", fill: "none", stroke: INK, sw: 3, detail: true },
		],
	},
	paperclip: {
		transform: "rotate(18 50 50)",
		shapes: [
			{ d: "M64 30V62A16 16 0 0 1 32 62V26A12 12 0 0 1 56 26V58", fill: "none", sw: 12 },
			{ d: "M64 30V62A16 16 0 0 1 32 62V26A12 12 0 0 1 56 26V58", fill: "none", stroke: B, sw: 5.5, detail: true },
		],
	},
	pencil: {
		transform: "rotate(36 50 50)",
		shapes: [
			{ d: "M38 70H62L50 92Z", fill: W },
			{ rect: [38, 22, 24, 48], fill: Y },
			{ rect: [38, 12, 24, 12, 4], fill: C },
			{ d: "M38 24H62", fill: "none", stroke: INK, sw: 3, detail: true },
			{ d: "M45 82H55L50 92Z", fill: INK, stroke: INK, sw: 1, detail: true },
		],
	},
	plane: {
		shapes: [
			{ d: "M8 46L90 12L46 58Z", fill: W },
			{ d: "M46 58L90 12L62 86Z", fill: B },
			{ d: "M46 58L48 80L56 68", fill: "none", stroke: INK, sw: 2.5, detail: true },
		],
	},
	scissors: {
		shapes: [
			{ d: "M24 62L56 8L66 12L38 68Z", fill: W },
			{ d: "M72 62L40 8L30 12L58 68Z", fill: W },
			{ circle: [24, 76, 13], fill: C },
			{ circle: [72, 76, 13], fill: C },
			{ circle: [24, 76, 5], fill: W, detail: true },
			{ circle: [72, 76, 5], fill: W, detail: true },
			{ circle: [48, 40, 4], fill: Y, detail: true },
		],
	},
} satisfies Record<string, Drawing>;

export type DrawingName = keyof typeof drawings;

function renderShape(shape: Shape, index: number, mode: "color" | "shadow"): ReactNode {
	const shadow = mode === "shadow";
	const fill = shadow ? (shape.fill === "none" ? "none" : "var(--c-shadow)") : shape.fill;
	const stroke = shadow ? "var(--c-shadow)" : (shape.stroke ?? OUTLINE);
	const common = {
		fill,
		stroke,
		strokeWidth: shape.sw ?? 3,
		strokeLinejoin: "round" as const,
		strokeLinecap: "round" as const,
		fillRule: shape.evenodd ? ("evenodd" as const) : undefined,
	};
	if (shape.rect) {
		const [x, y, w, h, r] = shape.rect;
		return <rect key={index} x={x} y={y} width={w} height={h} rx={r} {...common} />;
	}
	if (shape.circle) {
		const [cx, cy, r] = shape.circle;
		return <circle key={index} cx={cx} cy={cy} r={r} {...common} />;
	}
	return <path key={index} d={shape.d} {...common} />;
}

/** The two layers of a drawing: the offset shadow, then the colour. */
export function DrawingLayers({ name }: { name: DrawingName }) {
	const drawing: Drawing = drawings[name];
	return (
		<>
			<g transform="translate(4 4)">
				<g transform={drawing.transform}>
					{drawing.shapes.map((shape, index) => (shape.detail ? null : renderShape(shape, index, "shadow")))}
				</g>
			</g>
			<g transform={drawing.transform}>{drawing.shapes.map((shape, index) => renderShape(shape, index, "color"))}</g>
		</>
	);
}
