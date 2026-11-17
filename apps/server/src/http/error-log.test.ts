import { describe, expect, it } from "vite-plus/test";
import { describeError } from "./error-log";

const secret = "private-value@example.test";

describe("describeError", () => {
	it("logs frames of an ordinary error and none of its message", () => {
		const described = describeError(new TypeError(`Failed query: select 1\nparams: ${secret}`));
		expect(described).toMatchObject({ code: "INTERNAL_SERVER_ERROR", errorName: "TypeError" });
		const stack = (described as { stack?: string[] }).stack ?? [];
		expect(stack.length).toBeGreaterThan(0);
		for (const frame of stack) expect(frame).toMatch(/^at .*:\d+:\d+\)?$/);
		expect(JSON.stringify(described)).not.toContain(secret);
	});

	it("does not take a line of the message for a frame, even when the message changed after the stack was made", () => {
		const error = new Error(`first line\nat ${secret} leaked\n    at ${secret} indented`);
		// Reading the stack fixes its text; the message inside it no longer matches the current one.
		expect(error.stack).toContain(secret);
		error.message = "replaced";
		const described = describeError(error);
		expect(JSON.stringify(described)).not.toContain(secret);
		expect((described as { stack?: string[] }).stack?.length ?? 0).toBeGreaterThan(0);
	});

	it("keeps the frame shapes V8 prints", () => {
		const error = new Error("x");
		error.stack = [
			"Error: x",
			"    at handler (file:///app/apps/server/dist/index.mjs:1234:17)",
			"    at /srv/app/src/rpc/handler.ts:15:12",
			"    at async Promise.all (index 0)",
			"    at new Foo (node:internal/modules/cjs/loader:1554:14)",
			"    at Object.<anonymous> (index.js:12:3)",
			"    at not a frame at all",
		].join("\n");
		expect((describeError(error) as { stack?: string[] }).stack).toEqual([
			"at handler (file:///app/apps/server/dist/index.mjs:1234:17)",
			"at /srv/app/src/rpc/handler.ts:15:12",
			"at async Promise.all (index 0)",
			"at new Foo (node:internal/modules/cjs/loader:1554:14)",
			"at Object.<anonymous> (index.js:12:3)",
		]);
	});

	// Regression: an install directory with a space (or any character a file URL percent-encodes) used to drop every
	// frame. These are the shapes V8 prints for ESM and CommonJS modules under such a directory.
	it("keeps frames from absolute paths that contain spaces or percent-encoding", () => {
		const error = new Error("x");
		error.stack = [
			"Error: x",
			"    at inner (file:///Users/me/My%20Projects/app/dist/index.mjs:1:27)",
			"    at file:///srv/r%C3%A9sum%C3%A9/index.mjs:4:2",
			"    at Object.<anonymous> (/Users/me/My Projects/app/index.cjs:2:13)",
			"    at /Users/me/My Projects/app/index.cjs:3:4",
			"    at main (C:\\Program Files\\app\\index.js:5:6)",
		].join("\n");
		expect((describeError(error) as { stack?: string[] }).stack).toEqual([
			"at inner (file:///Users/me/My%20Projects/app/dist/index.mjs:1:27)",
			"at file:///srv/r%C3%A9sum%C3%A9/index.mjs:4:2",
			"at Object.<anonymous> (/Users/me/My Projects/app/index.cjs:2:13)",
			"at /Users/me/My Projects/app/index.cjs:3:4",
			"at main (C:\\Program Files\\app\\index.js:5:6)",
		]);
	});

	it("still rejects message-like lines with spaces that are not absolute paths", () => {
		const error = new Error("x");
		error.stack = [
			"Error: x",
			`    at ${secret} and more:1:2`,
			`    at private value (shared with ${secret}:3:4)`,
			"    at handler (/app/index.js:1:1)",
		].join("\n");
		const described = describeError(error);
		expect((described as { stack?: string[] }).stack).toEqual(["at handler (/app/index.js:1:1)"]);
		expect(JSON.stringify(described)).not.toContain(secret);
	});
});
