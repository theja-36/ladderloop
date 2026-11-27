// Test fixture: reports what the worker can see of the parent's environment.
import { parentPort } from "node:worker_threads";
parentPort.postMessage({
	ok: true,
	raw: {
		pageCount: 1,
		links: [],
		envKeys: Object.keys(process.env).length,
		hasSecret: Boolean(process.env.AUTH_SECRET || process.env.DATABASE_URL),
	},
});
