/**
 * The readiness centre gathers what the person's own records already say: the guide's findings on saved applications,
 * dates someone stated, and gaps their saved fit checks named. Each line points back to the record it came from.
 */
import type { ReadinessOverview } from "@reactive-resume/schema/workspace";
import { ORPCError } from "@orpc/client";
import { and, asc, desc, eq, gte, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { env } from "@reactive-resume/env/server";
import { isEarlyCareer } from "../employers/service";
import { guideService } from "../guide/service";

const APPLICATIONS = 25;

const day = (now: Date, timeZone: string) => {
	try {
		return new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
	} catch {
		return new Intl.DateTimeFormat("en-CA", { timeZone: "UTC" }).format(now);
	}
};

function savedApplications(userId: string) {
	return db
		.select({
			id: tables.application.id,
			company: tables.application.company,
			role: tables.application.role,
			deadline: tables.application.deadline,
			kind: tables.application.opportunityKind,
		})
		.from(tables.application)
		.where(
			and(
				eq(tables.application.userId, userId),
				eq(tables.application.status, "saved"),
				isNull(tables.application.trashedAt),
			),
		)
		.orderBy(asc(tables.application.deadline), desc(tables.application.updatedAt))
		.limit(APPLICATIONS);
}

async function deadlines(userId: string, today: string): Promise<ReadinessOverview["deadlines"]> {
	const live = and(eq(tables.application.userId, userId), isNull(tables.application.trashedAt));
	const [applications, listings, offers, followUps] = await Promise.all([
		db
			.select({
				id: tables.application.id,
				company: tables.application.company,
				title: tables.application.role,
				date: tables.application.deadline,
				kind: tables.application.opportunityKind,
			})
			.from(tables.application)
			.where(and(live, eq(tables.application.status, "saved"), gte(tables.application.deadline, today)))
			.limit(100),
		db
			.select({
				id: tables.jobListing.id,
				company: tables.jobListing.company,
				title: tables.jobListing.title,
				date: tables.jobListing.deadline,
				kind: tables.jobListing.kind,
			})
			.from(tables.jobListingState)
			.innerJoin(tables.jobListing, eq(tables.jobListing.id, tables.jobListingState.listingId))
			.where(
				and(
					eq(tables.jobListingState.userId, userId),
					eq(tables.jobListingState.state, "saved"),
					// A saved listing that became an application is already counted as one.
					isNull(tables.jobListingState.applicationId),
					eq(tables.jobListing.status, "open"),
					env.FLAG_ENABLE_SAMPLE_LISTINGS ? undefined : eq(tables.jobListing.isSample, false),
					gte(tables.jobListing.deadline, today),
				),
			)
			.limit(100),
		db
			.select({
				id: tables.application.id,
				company: tables.application.company,
				title: tables.application.role,
				data: tables.careerArtifact.data,
				kind: tables.application.opportunityKind,
			})
			.from(tables.careerArtifact)
			.innerJoin(tables.application, eq(tables.application.id, tables.careerArtifact.applicationId))
			.where(
				and(
					eq(tables.careerArtifact.userId, userId),
					live,
					eq(tables.application.status, "offer"),
					sql`${tables.careerArtifact.data}->>'kind' = 'offer'`,
				),
			)
			// Newest first, so an application's latest terms are the ones read.
			.orderBy(desc(tables.careerArtifact.createdAt))
			.limit(50),
		// A follow-up that is overdue still needs doing, so past dates are kept.
		db
			.select({
				id: tables.outreachContact.id,
				company: tables.outreachContact.company,
				title: tables.outreachContact.name,
				date: tables.outreachContact.nextFollowUpOn,
			})
			.from(tables.outreachContact)
			.where(and(eq(tables.outreachContact.userId, userId), isNotNull(tables.outreachContact.nextFollowUpOn)))
			.orderBy(asc(tables.outreachContact.nextFollowUpOn))
			.limit(100),
	]);
	const entry = (
		kind: ReadinessOverview["deadlines"][number]["kind"],
		row: { id: string; company: string; title: string; kind: string },
		date: string,
	) => ({
		date,
		kind,
		id: row.id,
		company: row.company,
		title: row.title,
		earlyCareer: isEarlyCareer(row.title, row.kind),
	});
	return [
		...applications.flatMap((row) => (row.date ? [entry("application", row, row.date)] : [])),
		...followUps.flatMap((row) => (row.date ? [entry("follow-up", { ...row, kind: "job" }, row.date)] : [])),
		...listings.flatMap((row) => (row.date ? [entry("saved-listing", row, row.date)] : [])),
		...offers.flatMap((row, index) => {
			if (row.data.kind !== "offer" || offers.findIndex((other) => other.id === row.id) !== index) return [];
			const respondBy = row.data.respondBy?.slice(0, 10);
			return respondBy && respondBy >= today ? [entry("offer", row, respondBy)] : [];
		}),
	].sort((a, b) => a.date.localeCompare(b.date) || a.company.localeCompare(b.company));
}

/** What each live application's latest fit check marked as missing. */
async function gaps(userId: string): Promise<ReadinessOverview["gaps"]> {
	const [fits, resources] = await Promise.all([
		db
			.select({
				applicationId: tables.application.id,
				company: tables.application.company,
				data: tables.careerArtifact.data,
			})
			.from(tables.careerArtifact)
			.innerJoin(tables.application, eq(tables.application.id, tables.careerArtifact.applicationId))
			.where(
				and(
					eq(tables.careerArtifact.userId, userId),
					eq(tables.application.userId, userId),
					isNull(tables.application.trashedAt),
					sql`${tables.careerArtifact.data}->>'kind' = 'fit'`,
				),
			)
			.orderBy(desc(tables.careerArtifact.createdAt))
			.limit(200),
		db
			.select()
			.from(tables.skillResource)
			.where(eq(tables.skillResource.userId, userId))
			.orderBy(asc(tables.skillResource.createdAt)),
	]);
	const seen = new Set<string>();
	const bySkill = new Map<string, ReadinessOverview["gaps"][number]>();
	const entryFor = (skill: string) => {
		const key = skill.trim().toLowerCase();
		let entry = bySkill.get(key);
		if (!entry) {
			entry = { skill: skill.trim().slice(0, 200), applications: [], resources: [] };
			bySkill.set(key, entry);
		}
		return entry;
	};
	for (const fit of fits) {
		if (seen.has(fit.applicationId) || fit.data.kind !== "fit") continue;
		seen.add(fit.applicationId);
		for (const requirement of fit.data.requirements) {
			// A word match names the skills it didn't find; a model's check only has the requirement's wording.
			const skills = requirement.missingTerms?.length
				? requirement.missingTerms
				: requirement.status === "missing"
					? [requirement.text]
					: [];
			for (const skill of skills) {
				const { applications } = entryFor(skill);
				if (!applications.some((entry) => entry.id === fit.applicationId))
					applications.push({ id: fit.applicationId, company: fit.company });
			}
		}
	}
	for (const resource of resources)
		entryFor(resource.skill).resources.push({
			id: resource.id,
			url: resource.url,
			note: resource.note,
			done: resource.done,
		});
	return [...bySkill.values()].sort((a, b) => b.applications.length - a.applications.length).slice(0, 40);
}

export const readinessService = {
	async overview(userId: string, now = new Date()): Promise<ReadinessOverview> {
		const [owner] = await db
			.select({ timezone: tables.user.timezone })
			.from(tables.user)
			.where(eq(tables.user.id, userId));
		const saved = await savedApplications(userId);
		const applications = [];
		// One at a time, so a long list doesn't take the whole connection pool.
		for (const application of saved) {
			const { findings } = await guideService.readiness(userId, application.id, now);
			const top = findings.find((finding) => finding.level !== "note");
			applications.push({
				id: application.id,
				company: application.company,
				role: application.role,
				deadline: application.deadline,
				earlyCareer: isEarlyCareer(application.role, application.kind),
				fix: findings.filter((finding) => finding.level === "fix").length,
				check: findings.filter((finding) => finding.level === "check").length,
				top: top ?? null,
			});
		}
		return {
			applications,
			deadlines: await deadlines(userId, day(now, owner?.timezone ?? "UTC")),
			gaps: await gaps(userId),
		};
	},

	/** The link is the person's own choice; lol suggests none and opens none. */
	async addResource(userId: string, input: { skill: string; url: string; note: string }) {
		await db
			.insert(tables.skillResource)
			.values({ userId, ...input })
			.onConflictDoNothing();
	},

	async setResourceDone(userId: string, id: string, done: boolean) {
		const updated = await db
			.update(tables.skillResource)
			.set({ done })
			.where(and(eq(tables.skillResource.id, id), eq(tables.skillResource.userId, userId)))
			.returning({ id: tables.skillResource.id });
		if (!updated.length) throw new ORPCError("NOT_FOUND");
	},

	async deleteResource(userId: string, id: string) {
		const removed = await db
			.delete(tables.skillResource)
			.where(and(eq(tables.skillResource.id, id), eq(tables.skillResource.userId, userId)))
			.returning({ id: tables.skillResource.id });
		if (!removed.length) throw new ORPCError("NOT_FOUND");
	},
};
