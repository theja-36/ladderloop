// Test fixture: a well-behaved worker.
import { parentPort, workerData } from "node:worker_threads";
parentPort.postMessage({ ok: true, raw: { pageCount: 2, links: [], bytes: workerData.data.byteLength } });
