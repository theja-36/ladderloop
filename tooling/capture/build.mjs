import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { zipSync } from "fflate";
const here = fileURLToPath(new URL(".", import.meta.url));
const outdir = fileURLToPath(new URL("../../apps/web/public/capture-helper/", import.meta.url));
await mkdir(outdir, { recursive: true });
await build({
	entryPoints: [here + "popup.mjs"],
	bundle: true,
	format: "esm",
	outfile: outdir + "popup.js",
	target: "chrome120",
});
await build({
	entryPoints: [here + "content.ts"],
	bundle: true,
	format: "iife",
	globalName: "RRPosting",
	outfile: outdir + "content.js",
	target: "chrome120",
});
await writeFile(
	outdir + "content.js",
	(await readFile(outdir + "content.js", "utf8")) + "\nRRPosting.captureDocument(document, location.href);\n",
);
// The filling script is the exact source the browser tests exercise, written out as its own file.
const engine = await build({
	entryPoints: [fileURLToPath(new URL("../../packages/utils/src/form-fill.ts", import.meta.url))],
	bundle: true,
	format: "esm",
	write: false,
});
const { FORM_FILL_SCRIPT } = await import(`data:text/javascript,${encodeURIComponent(engine.outputFiles[0].text)}`);
await writeFile(outdir + "form-fill.js", FORM_FILL_SCRIPT);
for (const file of ["manifest.json", "popup.html"]) await copyFile(here + file, outdir + file);

const files = ["manifest.json", "popup.html", "popup.js", "content.js", "form-fill.js"];
await writeFile(
	outdir + "../capture-helper.zip",
	zipSync(
		Object.fromEntries(
			await Promise.all(files.map(async (name) => [name, new Uint8Array(await readFile(outdir + name))])),
		),
	),
);
