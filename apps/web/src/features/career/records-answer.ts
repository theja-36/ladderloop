import type { ApplicationStatus, ApplicationTimelineEntry } from "@reactive-resume/schema/applications/data";
import { upcomingApplicationEvents } from "@reactive-resume/schema/applications/upcoming";

/**
 * Questions answered from a person's own records, with no model: the question is matched to one of a few topics by its
 * words, and every line of an answer names the application it came from. What it can't match, it says so.
 */
export type RecordedApplication = {
	id: string;
	company: string;
	role: string;
	status: ApplicationStatus;
	activity: readonly ApplicationTimelineEntry[];
	followUpAt: Date | string | null;
	followUpDateOnly?: boolean | undefined;
	followUpNote: string | null;
	deadline?: string | null | undefined;
};

export type Topic = "company" | "dates" | "waiting" | "gaps" | "pipeline" | "unknown";
export type Question = { topic: Topic; applications: RecordedApplication[] };

export const QUIET_AFTER_DAYS = 14;

const word = (value: string) => value.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function readQuestion(text: string, applications: readonly RecordedApplication[]): Question {
	const named = applications.filter(
		({ company }) =>
			company.trim().length > 1 &&
			new RegExp(`(?<![\\p{L}\\p{N}])${word(company.trim())}(?![\\p{L}\\p{N}])`, "iu").test(text),
	);
	if (named.length > 0) return { topic: "company", applications: named };
	const topic: Topic = /\b(deadlines?|due|dates?|when|interviews?|calendar|coming up|next|today|this week)\b/i.test(
		text,
	)
		? "dates"
		: /\b(wait\w*|heard|hear back|follow.?up|silent|quiet|ghost\w*|chase)\b/i.test(text)
			? "waiting"
			: /\b(gaps?|skills?|missing|learn|improve|weak\w*)\b/i.test(text)
				? "gaps"
				: /\b(how many|status|pipeline|progress|applied|applications|where am i)\b/i.test(text)
					? "pipeline"
					: "unknown";
	return { topic, applications: [] };
}

export type Dated = {
	application: RecordedApplication;
	at: Date;
	kind: "interview" | "follow-up" | "offer" | "deadline";
};

/** Interviews, follow-ups and offer replies ahead, plus closing dates of jobs not yet applied to. Soonest first. */
export function datesAhead(applications: readonly RecordedApplication[], now: Date, timeZone: string): Dated[] {
	const events: Dated[] = upcomingApplicationEvents(applications, undefined, now, timeZone).map((event) => ({
		application: event.application,
		at: event.at,
		kind: event.kind,
	}));
	const today = now.toISOString().slice(0, 10);
	for (const application of applications)
		if (application.status === "saved" && application.deadline && application.deadline >= today)
			events.push({ application, at: new Date(`${application.deadline}T12:00:00Z`), kind: "deadline" });
	return events.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, 8);
}

/** Sent and not yet answered, with nothing recorded for two weeks or more. Longest quiet first. */
export function quietApplications(applications: readonly RecordedApplication[], now: Date) {
	return applications
		.filter(({ status }) => status === "applied" || status === "screening")
		.flatMap((application) => {
			const times = application.activity.map((entry) => new Date(entry.at).getTime()).filter((at) => at <= +now);
			if (times.length === 0) return [];
			const days = Math.floor((+now - Math.max(...times)) / 86_400_000);
			return days >= QUIET_AFTER_DAYS ? [{ application, days }] : [];
		})
		.sort((a, b) => b.days - a.days)
		.slice(0, 8);
}
