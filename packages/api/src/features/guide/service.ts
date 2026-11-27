import type { ApplicationFacts } from "./rules";
import type { GuideFinding, GuideNext, GuideReadiness, GuideRule } from "@reactive-resume/schema/guide";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { createHash } from "node:crypto";
import { ORPCError } from "@orpc/client";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { stripHtml } from "@reactive-resume/utils/string";
import { careerService } from "../career/service";
import { detectSponsorshipEvidence } from "../listings/evidence";
import { applicationFindings, setupFindings } from "./rules";

/** How many saved applications "next step" looks at, soonest deadline first. */
const NEXT_STEP_APPLICATIONS = 10;

type Application = typeof tables.application.$inferSelect;
type Person = { timezone: string; sponsorshipNeed: ApplicationFacts["sponsorshipNeed"]; setupDone: boolean };

const detailHash = (detail: string | null) =>
	createHash("sha256")
		.update(detail ?? "")
		.digest("hex")
		.slice(0, 32);

function today(now: Date, timezone: string) {
	const format = (timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
	try {
		return format(timezone);
	} catch {
		return format("UTC");
	}
}

const SKIPPED_KEYS = new Set(["id", "icon", "iconColor", "url", "website", "picture", "options", "hidden", "columns"]);

/** The words a reader would see, without ids, icons, links or hidden entries. */
function visibleText(value: unknown, out: string[] = []): string[] {
	if (typeof value === "string") {
		const text = stripHtml(value);
		if (text) out.push(text);
	} else if (Array.isArray(value)) {
		for (const entry of value) visibleText(entry, out);
	} else if (value && typeof value === "object" && (value as { hidden?: unknown }).hidden !== true) {
		for (const [key, entry] of Object.entries(value)) if (!SKIPPED_KEYS.has(key)) visibleText(entry, out);
	}
	return out;
}

const resumeFacts = (data: ResumeData) => ({
	email: data.basics.email,
	phone: data.basics.phone,
	text: visibleText([data.basics.headline, data.summary, data.sections, data.customSections]).join("\n"),
});

async function readPerson(userId: string): Promise<Person> {
	const [profile, [owner]] = await Promise.all([
		careerService.profile(userId),
		db.select({ timezone: tables.user.timezone }).from(tables.user).where(eq(tables.user.id, userId)),
	]);
	return {
		timezone: owner?.timezone ?? "UTC",
		sponsorshipNeed: profile.sponsorshipNeed ?? null,
		setupDone: profile.onboarding?.status === "completed" || profile.onboarding?.status === "skipped",
	};
}

/** The person's applications, read once however many are being checked against each other. */
const readApplicationList = (userId: string) =>
	db
		.select({
			id: tables.application.id,
			company: tables.application.company,
			role: tables.application.role,
			status: tables.application.status,
			submittedAt: tables.application.submittedAt,
		})
		.from(tables.application)
		.where(and(eq(tables.application.userId, userId), isNull(tables.application.trashedAt)))
		.orderBy(desc(tables.application.updatedAt))
		.limit(500);

type ApplicationList = Awaited<ReturnType<typeof readApplicationList>>;

/** Every read is filtered by the owner, including the rows an application points to. */
async function readFacts(userId: string, application: Application, all: ApplicationList, person: Person, now: Date) {
	const others = all.filter((other) => other.id !== application.id);
	const [[linked], [fit], [resume], [letter]] = await Promise.all([
		db
			.select({
				status: tables.jobListing.status,
				lastCheckedAt: tables.jobListing.lastCheckedAt,
				sponsorship: tables.jobListing.sponsorship,
				sourceLabel: tables.jobSource.label,
			})
			.from(tables.jobListingState)
			.innerJoin(tables.jobListing, eq(tables.jobListing.id, tables.jobListingState.listingId))
			.innerJoin(tables.jobSource, eq(tables.jobSource.id, tables.jobListing.sourceId))
			.where(and(eq(tables.jobListingState.userId, userId), eq(tables.jobListingState.applicationId, application.id)))
			.limit(1),
		db
			.select({ data: tables.careerArtifact.data })
			.from(tables.careerArtifact)
			.where(
				and(
					eq(tables.careerArtifact.userId, userId),
					eq(tables.careerArtifact.applicationId, application.id),
					sql`${tables.careerArtifact.data}->>'kind' = 'fit'`,
				),
			)
			.orderBy(desc(tables.careerArtifact.createdAt))
			.limit(1),
		application.resumeId
			? db
					.select({ data: tables.resume.data })
					.from(tables.resume)
					.where(
						and(
							eq(tables.resume.id, application.resumeId),
							eq(tables.resume.userId, userId),
							isNull(tables.resume.trashedAt),
						),
					)
			: Promise.resolve([]),
		application.coverLetterId
			? db
					.select()
					.from(tables.coverLetter)
					.where(
						and(
							eq(tables.coverLetter.id, application.coverLetterId),
							eq(tables.coverLetter.userId, userId),
							isNull(tables.coverLetter.trashedAt),
						),
					)
			: Promise.resolve([]),
	]);

	const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
	const facts: ApplicationFacts = {
		status: application.status,
		company: application.company,
		deadline: application.deadline,
		sourceUrl: application.sourceUrl,
		postingText: application.jobDescription,
		today: today(now, person.timezone),
		now,
		listing: linked
			? { closed: linked.status === "closed", lastCheckedAt: linked.lastCheckedAt, sourceLabel: linked.sourceLabel }
			: null,
		sponsorship: [...(linked?.sponsorship ?? []), ...detectSponsorshipEvidence(application.jobDescription ?? "")],
		alreadyApplied: others.some(
			(other) =>
				same(other.company, application.company) &&
				same(other.role, application.role) &&
				(other.submittedAt !== null || other.status !== "saved"),
		),
		fit:
			fit?.data.kind === "fit"
				? { missing: fit.data.requirements.filter((entry) => entry.status === "missing").map((entry) => entry.text) }
				: null,
		resume: resume ? resumeFacts(resume.data) : null,
		letter: letter
			? {
					// A structured letter prints the recipient, greeting and sign-off from their own fields.
					text: (letter.layout === "freeform"
						? [stripHtml(letter.content)]
						: [letter.recipientCompany, letter.greeting ?? "", stripHtml(letter.content), letter.signOff ?? ""]
					).join("\n"),
				}
			: null,
		otherCompanies: [...new Set(others.map((other) => other.company))],
		sponsorshipNeed: person.sponsorshipNeed,
	};
	return facts;
}

async function setupFor(userId: string, person: Person) {
	const [[resume], [search], [application]] = await Promise.all([
		db
			.select({ id: tables.resume.id })
			.from(tables.resume)
			.where(and(eq(tables.resume.userId, userId), isNull(tables.resume.trashedAt)))
			.limit(1),
		db
			.select({ id: tables.savedSearch.id })
			.from(tables.savedSearch)
			.where(eq(tables.savedSearch.userId, userId))
			.limit(1),
		db
			.select({ id: tables.application.id })
			.from(tables.application)
			.where(and(eq(tables.application.userId, userId), isNull(tables.application.trashedAt)))
			.limit(1),
	]);
	return setupFindings({
		setupDone: person.setupDone,
		hasResume: Boolean(resume),
		hasSavedSearch: Boolean(search),
		hasApplication: Boolean(application),
	});
}

async function readDismissals(userId: string) {
	const rows = await db.select().from(tables.guideDismissal).where(eq(tables.guideDismissal.userId, userId));
	const set = new Set(rows.map((row) => `${row.scope}\n${row.rule}\n${row.detailHash}`));
	return (scope: string, finding: GuideFinding) => set.has(`${scope}\n${finding.rule}\n${detailHash(finding.detail)}`);
}

async function ownApplication(userId: string, applicationId: string) {
	const [row] = await db
		.select()
		.from(tables.application)
		.where(
			and(
				eq(tables.application.id, applicationId),
				eq(tables.application.userId, userId),
				isNull(tables.application.trashedAt),
			),
		);
	// Someone else's id answers exactly like a missing one.
	if (!row) throw new ORPCError("NOT_FOUND");
	return row;
}

async function findingsFor(userId: string, scope: string, now: Date): Promise<GuideFinding[]> {
	const person = await readPerson(userId);
	if (scope === "account") return setupFor(userId, person);
	const [application, all] = await Promise.all([ownApplication(userId, scope), readApplicationList(userId)]);
	return applicationFindings(await readFacts(userId, application, all, person, now));
}

export const guideService = {
	async readiness(userId: string, applicationId: string, now = new Date()): Promise<GuideReadiness> {
		const [findings, dismissed] = await Promise.all([findingsFor(userId, applicationId, now), readDismissals(userId)]);
		return {
			findings: findings.filter((finding) => !dismissed(applicationId, finding)),
			dismissed: findings.filter((finding) => dismissed(applicationId, finding)),
		};
	},

	/**
	 * One suggestion: an application due within a week first, then unfinished setup, then the saved application with
	 * the soonest deadline that has something to look at. Notes never count as a next step for an application.
	 */
	async next(userId: string, now = new Date()): Promise<GuideNext> {
		const [person, dismissed, all] = await Promise.all([
			readPerson(userId),
			readDismissals(userId),
			readApplicationList(userId),
		]);
		const saved = await db
			.select()
			.from(tables.application)
			.where(
				and(
					eq(tables.application.userId, userId),
					eq(tables.application.status, "saved"),
					isNull(tables.application.trashedAt),
				),
			)
			// A passed deadline sorts behind upcoming ones and undated applications.
			.orderBy(
				sql`(${tables.application.deadline} < ${today(now, person.timezone)}) nulls first`,
				asc(tables.application.deadline),
				desc(tables.application.updatedAt),
			)
			.limit(NEXT_STEP_APPLICATIONS);
		const setup = (await setupFor(userId, person)).filter((finding) => !dismissed("account", finding));
		const day = today(now, person.timezone);
		const dueSoon = (deadline: string | null) =>
			deadline !== null && deadline >= day && Date.parse(deadline) - Date.parse(day) <= 7 * 86_400_000;
		const unfinished = setup.find((finding) => finding.level !== "note");

		for (const application of saved) {
			if (unfinished && !dueSoon(application.deadline)) break;
			const finding = applicationFindings(await readFacts(userId, application, all, person, now)).find(
				(entry) => entry.level !== "note" && !dismissed(application.id, entry),
			);
			if (finding)
				return {
					next: {
						...finding,
						application: { id: application.id, company: application.company, role: application.role },
					},
				};
		}
		const finding = unfinished ?? setup[0];
		return { next: finding ? { ...finding, application: null } : null };
	},

	/** Sets aside what the finding says now, as the server reads it. */
	async dismiss(userId: string, scope: string, rule: GuideRule, now = new Date()) {
		const finding = (await findingsFor(userId, scope, now)).find((entry) => entry.rule === rule);
		if (!finding) throw new ORPCError("NOT_FOUND");
		const hash = detailHash(finding.detail);
		await db
			.insert(tables.guideDismissal)
			.values({ userId, scope, rule, detailHash: hash })
			.onConflictDoUpdate({
				target: [tables.guideDismissal.userId, tables.guideDismissal.scope, tables.guideDismissal.rule],
				set: { detailHash: hash, createdAt: now },
			});
	},

	async restore(userId: string, scope: string, rule: GuideRule) {
		await db
			.delete(tables.guideDismissal)
			.where(
				and(
					eq(tables.guideDismissal.userId, userId),
					eq(tables.guideDismissal.scope, scope),
					eq(tables.guideDismissal.rule, rule),
				),
			);
	},
};
