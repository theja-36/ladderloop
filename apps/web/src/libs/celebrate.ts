/**
 * A short burst of paper confetti for the moments that deserve it (an offer, an accepted offer). It is decoration:
 * nothing waits for it, it never takes the pointer, assistive tech never sees it, and reduced motion skips it.
 *
 * Pieces are coloured from the art palette (`--art-*`), so the burst matches the illustrations in both themes.
 */
const PALETTE = ["--c-yellow", "--c-ink", "--c-white", "--c-red", "--c-blue", "--c-yellow"] as const;

type Origin = { x: number; y: number };

export function celebrate(origin?: Origin) {
	if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
	if (typeof Element === "undefined" || typeof Element.prototype.animate !== "function") return;
	if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

	const styles = getComputedStyle(document.documentElement);
	const colors = PALETTE.map((name) => styles.getPropertyValue(name).trim()).filter(Boolean);
	const from = origin ?? { x: window.innerWidth / 2, y: window.innerHeight / 3 };

	const layer = document.createElement("div");
	layer.setAttribute("aria-hidden", "true");
	layer.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:9999;overflow:hidden";
	document.body.append(layer);

	let longest = 0;
	for (let index = 0; index < 72; index += 1) {
		const piece = document.createElement("span");
		const width = 6 + Math.random() * 6;
		const round = Math.random() < 0.25;
		piece.style.cssText = [
			"position:absolute",
			`left:${from.x}px`,
			`top:${from.y}px`,
			`width:${width}px`,
			`height:${round ? width : width * 1.6}px`,
			`background:${colors[index % colors.length] ?? "#ffcf3f"}`,
			`border-radius:${round ? "50%" : "2px"}`,
			"border:1px solid #14110d",
			"box-sizing:border-box",
			"will-change:transform,opacity",
		].join(";");
		layer.append(piece);

		const angle = Math.random() * Math.PI * 2;
		const speed = 120 + Math.random() * 260;
		const dx = Math.cos(angle) * speed;
		const rise = -Math.abs(Math.sin(angle) * speed) - 60;
		const fall = 260 + Math.random() * 260;
		const spin = (Math.random() - 0.5) * 900;
		const duration = 1300 + Math.random() * 900;
		longest = Math.max(longest, duration);

		piece.animate(
			[
				{ transform: "translate(-50%, -50%) rotate(0deg)", opacity: 1 },
				{ transform: `translate(${dx * 0.7}px, ${rise}px) rotate(${spin * 0.5}deg)`, opacity: 1, offset: 0.35 },
				{ transform: `translate(${dx}px, ${fall}px) rotate(${spin}deg)`, opacity: 0 },
			],
			{ duration, easing: "cubic-bezier(0.22, 0.61, 0.36, 1)", fill: "forwards" },
		);
	}

	window.setTimeout(() => layer.remove(), longest + 100);
}
