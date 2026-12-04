import type { AutopilotSettings } from "@reactive-resume/schema/autopilot";
import type { ListingView } from "@reactive-resume/schema/listings";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { createHash } from "node:crypto";
import { and, count, eq, gte } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { env } from "@reactive-resume/env/server";
import { passesThresholds } from "@reactive-resume/resume/job-tailor";
import { applyByEmail } from "@reactive-resume/utils/apply-by-email";
import { getDefaultFileName } from "@reactive-resume/utils/file";
import { applicationProfileService } from "../application-profile/service";
import { applicationService } from "../applications/service";
import { isSafeToAct } from "../listings/verdict";
import { accessToken } from "../mail/connection";
import { type Attachment, type Fetcher, sendMessage } from "../mail/gmail";
import { resumeService } from "../resume/service";
import { EXPERIENCE_BLANK, hasBlank } from "./draft";

/**
 * Sending a prepared application by email (D-084). Autopilot sends only when every one of these holds; otherwise the
 * packet waits for the person as usual and the reason is shown:
 *
 * - the person switched sending on, signed in (a consent date is stored), and the kill switch is off;
 * - their Gmail is connected with the send scope;
 * - the posting asks for applications by email, to an address that belongs to the employer;
 * - the listing passes the fake-job screen;
 * - both scores reach the person's thresholds;
 * - the letter is the local draft from confirmed facts with no [blank], and no blocking question is open;
 * - today's limit is not reached.
 *
 * It never fills a form, never signs in anywhere and never answers a sensitive question. The resume attached is the
 * person's own, with only confirmed skills added (D-083).
 */
export type SendDeps = {
	fetcher?: Fetcher;
	/** Renders the resume PDF; replaced in tests. */
	renderPdf?: (data: ResumeData, filename: string) => Promise<Uint8Array>;
	now?: Date;
};

export type SendBlock =
	| "off"
	| "paused"
	| "no-consent"
	| "mail-not-connected"
	| "not-by-email"
	| "listing-check"
	| "scores"
	| "letter"
	| "questions"
	| "no-resume"
	| "daily-limit"
	| "failed";

export const SEND_BLOCK_TEXT: Record<SendBlock, string> = {
	off: "Sending by email is off.",
	paused: "Autopilot is paused.",
	"no-consent": "Sending by email has not been agreed to.",
	"mail-not-connected": "Gmail is not connected.",
	"not-by-email": "This employer takes applications on its own page, so you apply there.",
	"listing-check": "The posting has warning signs, so it is left for you to check.",
	scores: "The match or format score is below what you set.",
	letter: "The letter still needs your words.",
	questions: "A question needs your answer first.",
	"no-resume": "There is no resume to send.",
	"daily-limit": "Today's limit is reached.",
	failed: "Sending failed, so nothing was sent. It waits for you.",
};

/** Everything except the mailbox and the daily count, checked without the database: easy to test and to explain. */
export function sendBlock(input: {
	settings: AutopilotSettings;
	listing: ListingView;
	scores: { match: number; format: number } | null;
	letter: { body: string; origin: "local" | "ai" } | null;
	blockingQuestions: number;
	hasResume: boolean;
	now: Date;
}): { block: SendBlock } | { address: string } {
	const { settings } = input;
	if (!settings.autoSend.enabled) return { block: "off" };
	if (!settings.autoSend.consentAt) return { block: "no-consent" };
	if (settings.paused) return { block: "paused" };
	const target = applyByEmail({
		description: input.listing.description,
		company: input.listing.company,
		listingUrl: input.listing.listingUrl,
		applyUrl: input.listing.applyUrl,
	});
	if (!target) return { block: "not-by-email" };
	if (!isSafeToAct(input.listing, input.now)) return { block: "listing-check" };
	if (!input.hasResume) return { block: "no-resume" };
	if (
		!input.scores ||
		!passesThresholds(input.scores, {
			minMatch: settings.autoSend.minMatch,
			minFormat: settings.autoSend.minFormat,
		})
	)
		return { block: "scores" };
	if (!input.letter || input.letter.origin !== "local" || /\[[^\]]{8,}\]/.test(input.letter.body))
		return { block: "letter" };
	if (input.blockingQuestions > 0) return { block: "questions" };
	return { address: target.address };
}

const DAY_MS = 86_400_000;

async function sentToday(userId: string, now: Date) {
	const [row] = await db
		.select({ total: count() })
		.from(tables.autopilotSend)
		.where(
			and(eq(tables.autopilotSend.userId, userId), gte(tables.autopilotSend.sentAt, new Date(now.getTime() - DAY_MS))),
		);
	return row?.total ?? 0;
}

async function defaultRenderPdf(data: ResumeData, filename: string) {
	const { createResumePdfFile } = await import("@reactive-resume/pdf/server");
	const file = await createResumePdfFile({ data, filename, uploadOrigin: env.APP_URL });
	return new Uint8Array(await file.arrayBuffer());
}

export type SendOutcome = { sent: true; to: string } | { sent: false; block: SendBlock };

/**
 * Sends one prepared item. The `autopilot_send` row is the claim: inserted before the message goes, unique per item,
 * so a retry or a second worker never sends twice. A failure removes the claim and leaves the item for the person.
 */
export async function sendItem(
	input: {
		userId: string;
		itemId: string;
		applicationId: string;
		settings: AutopilotSettings;
		listing: ListingView;
		resume: { id: string; name: string; data: ResumeData } | null;
		tailored: ResumeData | null;
		scores: { match: number; format: number; added: string[] } | null;
		letter: { id: string; body: string; origin: "local" | "ai" } | null;
		blockingQuestions: number;
	},
	deps: SendDeps = {},
): Promise<SendOutcome> {
	const now = deps.now ?? new Date();
	const decision = sendBlock({
		settings: input.settings,
		listing: input.listing,
		scores: input.scores,
		letter: input.letter,
		blockingQuestions: input.blockingQuestions,
		hasResume: Boolean(input.resume),
		now,
	});
	const block = async (reason: SendBlock): Promise<SendOutcome> => {
		await db
			.update(tables.autopilotItem)
			.set({ notSentBecause: reason })
			.where(and(eq(tables.autopilotItem.id, input.itemId), eq(tables.autopilotItem.userId, input.userId)));
		return { sent: false, block: reason };
	};
	if ("block" in decision) return block(decision.block);
	if ((await sentToday(input.userId, now)) >= input.settings.maxPerDay) return block("daily-limit");
	const mail = await accessToken(input.userId, deps.fetcher, now);
	if (!mail) return block("mail-not-connected");
	if (!input.resume || !input.letter) return block("no-resume");

	const profile = await applicationProfileService.get(input.userId);
	const name =
		[profile?.data.givenName, profile?.data.familyName].filter(Boolean).join(" ").trim() ||
		input.resume.data.basics.name ||
		"Applicant";
	const subject = `Application: ${input.listing.title} - ${name}`;
	const data = input.tailored ?? input.resume.data;
	const filename = `${getDefaultFileName({ name: input.resume.name, slug: "resume", data })}.pdf`;
	const payloadHash = createHash("sha256")
		.update(JSON.stringify({ to: decision.address, subject, letter: input.letter.body, data }))
		.digest("hex");

	const [claim] = await db
		.insert(tables.autopilotSend)
		.values({
			userId: input.userId,
			itemId: input.itemId,
			applicationId: input.applicationId,
			toAddress: decision.address,
			subject,
			payloadHash,
			sentAt: now,
		})
		.onConflictDoNothing()
		.returning({ id: tables.autopilotSend.id });
	if (!claim) return { sent: false, block: "daily-limit" };

	try {
		// The tailored copy is saved as its own resume, so what was sent stays as it was (D-007).
		const sentResumeId = input.tailored
			? await resumeService.create({
					userId: input.userId,
					name: `${input.resume.name} – ${input.listing.company}`.slice(0, 120),
					tags: ["autopilot"],
					data: input.tailored,
				})
			: input.resume.id;
		const pdf = await (deps.renderPdf ?? defaultRenderPdf)(data, filename);
		const attachment: Attachment = { filename, contentType: "application/pdf", content: pdf };
		const message = await sendMessage(
			mail.token,
			{ from: mail.address, to: decision.address, subject, text: input.letter.body, attachments: [attachment] },
			deps.fetcher,
		);
		await db
			.update(tables.autopilotSend)
			.set({ messageId: message.id, threadId: message.threadId, resumeId: sentResumeId })
			.where(eq(tables.autopilotSend.id, claim.id));
		await db
			.update(tables.application)
			.set({ resumeId: sentResumeId })
			.where(and(eq(tables.application.id, input.applicationId), eq(tables.application.userId, input.userId)));
		await applicationService.update({ id: input.applicationId, userId: input.userId, status: "applied" });
		await applicationService.addNote({
			id: input.applicationId,
			userId: input.userId,
			text: `Sent by autopilot by email to ${decision.address}, with your letter and resume attached (match ${input.scores?.match ?? 0}, format ${input.scores?.format ?? 0}).`,
		});
		await db
			.update(tables.autopilotItem)
			.set({
				notSentBecause: null,
				proposals: [],
			})
			.where(and(eq(tables.autopilotItem.id, input.itemId), eq(tables.autopilotItem.userId, input.userId)));

		if (input.settings.autoSend.copyToMe) {
			const added = input.scores?.added.length
				? `Skills added from your confirmed skills: ${input.scores.added.join(", ")}.`
				: "No skills were added.";
			await sendMessage(
				mail.token,
				{
					from: mail.address,
					to: mail.address,
					subject: `Sent for you: ${input.listing.title} at ${input.listing.company}`,
					text: `Autopilot sent your application to ${decision.address}.\n\n${added}\nMatch score ${input.scores?.match ?? 0}, format score ${input.scores?.format ?? 0}.\n\nThe resume that was sent is attached. Pause autopilot at any time in the app.`,
					attachments: [attachment],
				},
				deps.fetcher,
			).catch(() => undefined);
		}
		return { sent: true, to: decision.address };
	} catch (error) {
		await db.delete(tables.autopilotSend).where(eq(tables.autopilotSend.id, claim.id));
		console.error("[autopilot] Sending by email failed", { itemId: input.itemId, reason: (error as Error)?.name });
		return block("failed");
	}
}

/**
 * The letter used for a send: the local draft (from confirmed facts only), minus any line that still asks the
 * person for their own words ("[Say why ...]"). Nothing is written in their place. A letter that has no confirmed
 * experience to point to (the experience blank) is never sent.
 */
export function sendableLetter(
	proposals: { id: string; kind: string; body: string; origin: "local" | "ai"; status: string }[],
) {
	const letter = proposals.find(
		(proposal) => proposal.kind === "cover-letter" && proposal.status !== "rejected" && proposal.origin === "local",
	);
	if (!letter || letter.body.includes(EXPERIENCE_BLANK)) return null;
	const body = letter.body
		.split("\n")
		.filter((line) => !/\[[^\]]{8,}\]/.test(line))
		.join("\n")
		.trim();
	if (body.length < 80 || hasBlank({ body } as Parameters<typeof hasBlank>[0])) return null;
	return { id: letter.id, body, origin: letter.origin };
}
