import type { FormFillPlan } from "@reactive-resume/utils/form-fill";
import z from "zod";
import { isSensitiveQuestion } from "@reactive-resume/utils/form-fill";

export const packetContactSchema = z.strictObject({
	givenName: z.string().max(200),
	familyName: z.string().max(200),
	email: z.string().max(320),
	phone: z.string().max(200),
});
export const packetTargetSchema = z
	.url()
	.max(2048)
	.refine((value) => {
		const url = new URL(value);
		return (
			!url.username &&
			!url.password &&
			!url.hash &&
			(url.protocol === "https:" ||
				(url.protocol === "http:" && ["localhost", "127.0.0.1", "10.0.2.2"].includes(url.hostname)))
		);
	}, "Use an HTTPS form URL without credentials or a fragment (HTTP loopback for testing).");
export const packetSelectionSchema = z.strictObject({
	applicationId: z.string().min(1),
	targetUrl: packetTargetSchema,
	includeContact: z.boolean(),
	answerIds: z
		.array(z.string().min(1))
		.max(20)
		.refine((ids) => new Set(ids).size === ids.length),
	letterWords: z
		.strictObject({
			locale: z.string().max(50),
			greeting: z.string().max(500),
			teamGreeting: z.string().max(500),
			hiringTeam: z.string().max(500),
			signOff: z.string().max(500),
		})
		.nullable()
		.default(null),
});
const answer = z.strictObject({
	id: z.string(),
	revision: z.number().int().positive(),
	question: z.string().max(2000),
	answer: z.string().max(6000),
	source: z.enum(["manual", "application", "ai-assisted"]),
	scope: z.enum(["application", "employer", "reusable"]),
	reviewedAt: z.iso.datetime(),
});
export const packetReviewSchema = z.strictObject({
	selection: packetSelectionSchema,
	fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
	application: z.strictObject({ id: z.string(), company: z.string(), role: z.string() }),
	contact: packetContactSchema.nullable(),
	profileRevision: z.string().nullable(),
	profileReviewedAt: z.string().nullable(),
	experience: z.string().max(30000),
	letterText: z.string().max(130000),
	answers: z.array(answer).max(20),
	documents: z
		.array(
			z.strictObject({ kind: z.enum(["resume", "letter"]), id: z.string(), name: z.string(), revision: z.string() }),
		)
		.max(2),
});
export const applicationPacketSchema = z.strictObject({
	format: z.literal("reactive-resume-application-packet"),
	version: z.literal(1),
	approvedAt: z.iso.datetime(),
	review: packetReviewSchema,
	documents: z
		.array(
			z.strictObject({
				kind: z.enum(["resume", "letter"]),
				id: z.string(),
				versionId: z.string(),
				name: z.string(),
				filename: z.string().max(200),
				sha256: z.string().regex(/^[a-f0-9]{64}$/),
				base64: z
					.string()
					.max(3_000_000)
					.regex(/^[A-Za-z0-9+/]*={0,2}$/),
			}),
		)
		.max(2),
});
export const approvePacketSchema = z.strictObject({
	selection: packetSelectionSchema,
	fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
	reviewed: z.literal(true),
});
export type PacketSelection = z.infer<typeof packetSelectionSchema>;
export type PacketReview = z.infer<typeof packetReviewSchema>;
export type ApplicationPacket = z.infer<typeof applicationPacketSchema>;

export type FillDestination = "greenhouse" | "lever" | "ashby";

/** The form families lol has a field list for. Null means the person copies everything by hand. */
export function fillDestination(address: string): FillDestination | null {
	let url: URL;
	try {
		url = new URL(address);
	} catch {
		return null;
	}
	if (/^(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io$/.test(url.hostname)) return "greenhouse";
	if (/^jobs\.(?:eu\.)?lever\.co$/.test(url.hostname)) return "lever";
	if (url.hostname === "jobs.ashbyhq.com") return "ashby";
	if (!["127.0.0.1", "localhost", "10.0.2.2"].includes(url.hostname)) return null;
	const part = url.pathname.split("/").find((value) => ["greenhouse", "lever", "ashby"].includes(value));
	return (part as FillDestination | undefined) ?? null;
}

/** Conservative candidate adapters. Only their field matching has been checked on real forms. */
export function packetFillPlan(packet: ApplicationPacket): FormFillPlan | null {
	const kind = fillDestination(packet.review.selection.targetUrl);
	if (!kind) return null;
	const review = packet.review;
	const contact = review.contact;
	const fields: FormFillPlan["fields"] = [];
	const source = `Reviewed profile ${review.profileRevision} (${review.profileReviewedAt})`;
	if (contact) {
		if (kind === "greenhouse")
			fields.push(
				{
					selector: '#first_name,input[name="job_application[first_name]"]',
					label: "First name",
					value: contact.givenName,
					source,
				},
				{
					selector: '#last_name,input[name="job_application[last_name]"]',
					label: "Last name",
					value: contact.familyName,
					source,
				},
			);
		else
			fields.push({
				selector: kind === "lever" ? 'input[name="name"]' : 'input[name="_systemfield_name"]',
				label: "Full name",
				value: `${contact.givenName} ${contact.familyName}`.trim(),
				source,
			});
		fields.push(
			{
				selector: kind === "ashby" ? 'input[name="_systemfield_email"]' : '#email,input[name="email"]',
				label: "Email",
				value: contact.email,
				source,
			},
			{
				selector: kind === "ashby" ? 'input[name="_systemfield_phone"]' : '#phone,input[name="phone"]',
				label: "Phone",
				value: contact.phone,
				source,
			},
		);
	}
	fields.push({
		selector: 'textarea#experience,textarea[name="work_history"]',
		label: "Work history",
		value: review.experience,
		source: `Resume ${packet.documents.find((document) => document.kind === "resume")?.versionId ?? "unavailable"}`,
	});
	for (const answer of review.answers)
		fields.push({
			question: answer.question,
			label: answer.question,
			value: answer.answer,
			source: `${answer.source}; ${answer.scope}; answer ${answer.id} revision ${answer.revision}; reviewed ${answer.reviewedAt}`,
		});
	return {
		targetUrl: review.selection.targetUrl,
		fields,
		files: packet.documents.map((document) => ({
			selector:
				document.kind === "resume"
					? 'input[type="file"][name="resume"],input[type="file"]#resume'
					: 'input[type="file"][name="letter"],input[type="file"][name="cover_letter"],input[type="file"]#cover_letter',
			filename: document.filename,
			base64: document.base64,
			sha256: document.sha256,
			source: `${document.kind} ${document.id} version ${document.versionId}; SHA-256 ${document.sha256}`,
		})),
	};
}

/** How long a copied fill sheet stays usable: the review it came from goes stale. */
export const FILL_SHEET_HOURS = 24;

/** The text of one approved packet, small enough to copy into the browser helper. Files are attached by hand. */
export const fillSheetSchema = z.strictObject({
	format: z.literal("lol-fill-sheet"),
	version: z.literal(1),
	approvedAt: z.iso.datetime(),
	targetUrl: packetTargetSchema,
	employer: z.string().max(200),
	role: z.string().max(300),
	fields: z
		.array(
			z.strictObject({
				selector: z.string().max(500).optional(),
				question: z.string().max(2000).optional(),
				label: z.string().min(1).max(2000),
				value: z.string().max(30000),
				source: z.string().max(500),
			}),
		)
		.max(30),
});
export type FillSheet = z.infer<typeof fillSheetSchema>;

/**
 * What the helper may fill from an approved packet. Null when lol has no field list for the destination. Sensitive
 * questions and empty values are left out and named, so the person knows to answer them on the form.
 */
export function packetFillSheet(packet: ApplicationPacket): { sheet: FillSheet; leftOut: string[] } | null {
	const plan = packetFillPlan(packet);
	if (!plan) return null;
	const fields: FillSheet["fields"] = [];
	const leftOut: string[] = [];
	for (const field of plan.fields) {
		const label = field.label ?? field.question ?? "";
		if (!field.value.trim()) continue;
		if (isSensitiveQuestion(label)) leftOut.push(label);
		else
			fields.push({
				...(field.selector ? { selector: field.selector } : {}),
				...(field.question ? { question: field.question } : {}),
				label,
				value: field.value,
				source: field.source.slice(0, 500),
			});
	}
	return {
		sheet: {
			format: "lol-fill-sheet",
			version: 1,
			approvedAt: packet.approvedAt,
			targetUrl: plan.targetUrl,
			employer: packet.review.application.company.slice(0, 200),
			role: packet.review.application.role.slice(0, 300),
			fields,
		},
		leftOut,
	};
}

export type FillSheetProblem = "unreadable" | "expired";

/** Read pasted text as a fill sheet. Anything that isn't exactly one, or is older than a day, is turned away. */
export function readFillSheet(text: string, now = Date.now()): { sheet: FillSheet } | { problem: FillSheetProblem } {
	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch {
		return { problem: "unreadable" };
	}
	const parsed = fillSheetSchema.safeParse(value);
	if (!parsed.success) return { problem: "unreadable" };
	const age = now - Date.parse(parsed.data.approvedAt);
	// A few minutes of clock difference between the server and this browser is allowed.
	if (age > FILL_SHEET_HOURS * 3_600_000 || age < -300_000) return { problem: "expired" };
	return { sheet: parsed.data };
}

export const sheetFillPlan = (sheet: FillSheet, options: { dryRun: boolean; notify: boolean }): FormFillPlan => ({
	targetUrl: sheet.targetUrl,
	fields: sheet.fields,
	files: [],
	...options,
});
