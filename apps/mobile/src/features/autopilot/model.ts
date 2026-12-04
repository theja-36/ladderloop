import type { AutopilotCounts, AutopilotQuestion, AutopilotRunResult } from "@reactive-resume/schema/autopilot";
import type { DismissReason } from "@reactive-resume/schema/listings";
import { t } from "@lingui/core/macro";

/** On, paused or off, from the counts the server returns. */
export const stateOf = (counts: Pick<AutopilotCounts, "enabled" | "paused">): "on" | "paused" | "off" =>
	!counts.enabled ? "off" : counts.paused ? "paused" : "on";

/** One line under the status: what waits, and how much of today's limit is left. */
export function autopilotSummary(counts: AutopilotCounts): string {
	if (!counts.enabled) return t`Nothing is being prepared.`;
	const waiting = counts.ready + counts.needsInput;
	return t`${waiting} waiting for you · ${counts.remainingToday} of ${counts.maxPerDay} left today`;
}

/** The answer to "Look for matches now", in words. Nothing is ever sent. */
export function runMessage(result: AutopilotRunResult): string {
	if (result.status === "skipped") {
		if (result.reason === "paused") return t`Autopilot is paused.`;
		if (result.reason === "quiet-hours") return t`It is inside your quiet hours.`;
		if (result.reason === "daily-limit") return t`You have reached today's limit.`;
		return t`Nothing was prepared this time.`;
	}
	if (result.prepared === 0 && result.needsInput === 0)
		return t`Looked at ${result.considered} listings. Nothing new matched your settings.`;
	return t`Prepared ${result.prepared}, ${result.needsInput} need your input. Nothing has been sent.`;
}

/** The questions the phone can take an answer to; the others are settled on the web. Same list as the web inbox. */
const ANSWERABLE: ReadonlySet<AutopilotQuestion["kind"]> = new Set([
	"letter-reason",
	"letter-experience",
	"skill-confirm",
]);

/** Why autopilot did not send a packet by itself (codes from the server's send step). */
export function notSentText(code: string): string {
	const texts: Record<string, string> = {
		off: t`sending by email is off.`,
		paused: t`autopilot is paused.`,
		"no-consent": t`sending by email has not been agreed to.`,
		"mail-not-connected": t`Gmail is not connected.`,
		"not-by-email": t`this employer takes applications on its own page, so you apply there.`,
		"listing-check": t`the posting has warning signs, so it is left for you to check.`,
		scores: t`the match or format score is below what you set.`,
		letter: t`the letter still needs your words.`,
		questions: t`a question needs your answer first.`,
		"no-resume": t`there is no resume to send.`,
		"daily-limit": t`today's limit is reached.`,
		failed: t`sending failed, so nothing was sent.`,
	};
	return texts[code] ?? t`it needs your review.`;
}
export const questionIsAnswerable = (question: AutopilotQuestion) => ANSWERABLE.has(question.kind);

export const dismissReasons = (): { value: DismissReason; label: string }[] => [
	{ value: "not-my-field", label: t`Not my field` },
	{ value: "wrong-level", label: t`Wrong level` },
	{ value: "wrong-place", label: t`Wrong place` },
	{ value: "employer", label: t`Not this employer` },
	{ value: "pay", label: t`The pay` },
	{ value: "other", label: t`Something else` },
];
