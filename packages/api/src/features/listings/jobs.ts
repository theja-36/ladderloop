import { runSavedSearchDigests } from "./digest";
import { pollDueSources } from "./poll";

/** One scheduler tick of listing work: read approved sources that are due, then write digests for saved searches. */
export async function runListingJobs() {
	await pollDueSources();
	await runSavedSearchDigests();
}
