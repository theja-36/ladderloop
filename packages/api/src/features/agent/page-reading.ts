import { env } from "@reactive-resume/env/server";
import { canFetchFrom } from "@reactive-resume/schema/job-sources";

/**
 * The assistant's `read_page` tool fetches a web page on the server. Like reading a job link, that goes through the
 * job-source registry (D-020, D-023): it stays off until a source is permitted. The tool still exists so the model can
 * be told, and answers by asking the user to paste the text.
 */
export function assertPageReadingAllowed() {
	if (!canFetchFrom("arbitrary-url", env.FLAG_ENABLE_JOB_SOURCE_FETCH).allowed)
		throw new Error("Reading web pages is turned off on this server. Ask the user to paste the text they want read.");
}
