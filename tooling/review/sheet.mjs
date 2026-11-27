import { readFileSync } from "node:fs";
import { basename } from "node:path";
// Tiles screenshots into one image for side-by-side review. Usage: node tooling/review/sheet.mjs <out.png> <columns> <png...>
import { chromium } from "@playwright/test";

const [out, columns, ...files] = process.argv.slice(2);
const cells = files
	.map(
		(file) =>
			`<figure><figcaption>${basename(file.replace(/\.png$/, ""))}${file.includes("/before/") ? " (before)" : file.includes("/after/") ? " (after)" : ""}</figcaption><img src="data:image/png;base64,${readFileSync(file).toString("base64")}"></figure>`,
	)
	.join("");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.setContent(
	`<style>body{margin:0;padding:8px;background:#555;display:grid;grid-template-columns:repeat(${columns},1fr);gap:8px;align-items:start;font:12px system-ui;color:#fff}figure{margin:0}img{width:100%;display:block}</style>${cells}`,
);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
