import { runLinkedinWeekly } from "../autopilot/linkedin-weekly";
import { runMailJobs } from "../autopilot/mail-jobs";
import { runAutopilot } from "../autopilot/run";
import { runInstantAlerts } from "./alerts";
import { runSavedSearchDigests } from "./digest";
import { closeExpiredListings } from "./expiry";
import { pollDueSources } from "./poll";

/**
 * One scheduler tick of listing work: read approved sources that are due, write digests for saved searches, alert
 * people who chose instant alerts, then let autopilot prepare applications for people who turned it on. Each step
 * is bounded, and a failing step never stops the next one.
 */
export async function runListingJobs() {
	const step = (name: string, run: () => Promise<unknown>) =>
		run().catch((error: unknown) => {
			console.error(`[listing-jobs] ${name} failed`, error);
		});
	await step("sources", pollDueSources);
	await step("expired listings", closeExpiredListings);
	await step("digests", runSavedSearchDigests);
	await step("alerts", runInstantAlerts);
	await step("autopilot", runAutopilot);
	await step("replies and follow-ups", runMailJobs);
	await step("linkedin weekly", runLinkedinWeekly);
}
