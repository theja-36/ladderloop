import type { SourceAdminView } from "@reactive-resume/schema/source-admin";
import { ORPCError } from "@orpc/client";
import { and, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { env } from "@reactive-resume/env/server";
import {
	approvalProblem,
	canFetchFrom,
	getJobSource,
	EDITABLE_TERMS_STATUSES,
	EVIDENCE_KINDS,
	isApprovable,
	isTermsEditable,
	JOB_SOURCES,
	withTerms,
} from "@reactive-resume/schema/job-sources";
import { NETWORK_ADAPTERS, type NetworkAdapterId } from "./adapters";
import { BOARD_TOKEN, pollDueSources, registerBoard } from "./poll";
import { activeTerms } from "./stored-approvals";

export { activeApprovals } from "./stored-approvals";

/**
 * Operator approvals of job sources (docs/decisions.md D-087). The registry in code holds each source's terms,
 * restrictions and evidence; an admin records here that they read them and approve use, with a scope and, for a
 * licensed source, the licence relied on. Nothing is fetched until the operator switch is also on.
 */

/** The settings each source needs from the deployment, by name. Only whether each is set is ever shown. */
const CREDENTIALS: Record<string, (keyof typeof env)[]> = {
	usajobs: ["USAJOBS_API_KEY", "USAJOBS_CONTACT_EMAIL"],
	adzuna: ["ADZUNA_APP_ID", "ADZUNA_APP_KEY"],
	reed: ["REED_API_KEY"],
	"find-an-apprenticeship": ["APPRENTICESHIPS_API_KEY"],
	"nav-norway": ["NAV_API_TOKEN"],
	jooble: ["JOOBLE_API_KEYS"],
};

/** Example board tokens per adapter, so an operator knows what to type. */
const BOARD_EXAMPLES: Partial<Record<NetworkAdapterId, string>> = {
	greenhouse: "the employer's board name, e.g. examplecorp",
	lever: "the employer's site name, e.g. examplecorp",
	ashby: "the employer's board name, e.g. examplecorp",
	usajobs: "a search name the adapter knows, e.g. student",
	himalayas: "latest",
	adzuna: "gb.data-analyst or gb.data-analyst.leeds",
	reed: "data-analyst or data-analyst.leeds",
	arbeitnow: "latest or visa",
	jobicy: "uk, europe or a country such as germany",
	jobtech: "latest or a keyword such as data-analyst",
	recruitee: "the employer's Recruitee subdomain",
	workable: "the employer's Workable subdomain",
	apprenticeships: "latest",
	personio: "the employer's Personio account",
	smartrecruiters: "the company identifier, e.g. ExampleGroup",
	nav: "alle, utvikler or utvikler.oslo",
	"le-forem": "latest or a keyword such as comptable",
	"nhs-jobs": "latest, nurse or data-analyst.leeds",
	jooble: "uk.data-analyst or de.werkstudent.berlin",
};

const adaptersFor = (registryId: string) =>
	(Object.entries(NETWORK_ADAPTERS) as [NetworkAdapterId, (typeof NETWORK_ADAPTERS)[NetworkAdapterId]][])
		.filter(([, adapter]) => adapter.registryId === registryId)
		.map(([id]) => id);

const iso = (value: Date | null | undefined) => (value ? value.toISOString() : null);

/** Everything the admin screen shows: each registry entry, its approval state, settings, boards and history. */
export async function sourceAdminView(): Promise<SourceAdminView> {
	const approvals = await db
		.select()
		.from(tables.jobSourceApproval)
		.orderBy(desc(tables.jobSourceApproval.approvedAt))
		.limit(200);
	const active = new Map(approvals.filter((row) => !row.revokedAt).map((row) => [row.registryId, row]));
	const boards = await db.select().from(tables.jobSource).where(eq(tables.jobSource.isSample, false));
	const runs = await db.select().from(tables.jobSourceRun).orderBy(desc(tables.jobSourceRun.startedAt)).limit(500);
	const lastRun = (sourceId: string) => {
		const run = runs.find((entry) => entry.sourceId === sourceId);
		return run
			? {
					at: run.startedAt.toISOString(),
					outcome: run.outcome,
					reason: run.reason,
					inserted: run.inserted,
					updated: run.updated,
					closed: run.closed,
					parsed: run.parsed,
				}
			: null;
	};
	const openCounts = await db
		.select({
			sourceId: tables.jobListing.sourceId,
			open: sql<number>`count(*) filter (where ${tables.jobListing.status} = 'open')::integer`,
			total: sql<number>`count(*)::integer`,
		})
		.from(tables.jobListing)
		.groupBy(tables.jobListing.sourceId);
	const inUse = await boardUse();
	const revokers = [...new Set(approvals.flatMap((row) => (row.revokedBy ? [row.revokedBy] : [])))];
	const names = new Map(
		revokers.length
			? (
					await db
						.select({ id: tables.user.id, name: tables.user.name })
						.from(tables.user)
						.where(inArray(tables.user.id, revokers))
				).map((row) => [row.id, row.name])
			: [],
	);

	const termsRows = await db
		.select()
		.from(tables.jobSourceTerms)
		.orderBy(desc(tables.jobSourceTerms.editedAt), desc(tables.jobSourceTerms.id))
		.limit(500);
	const newestTerms = await activeTerms();

	return {
		fetchEnabled: env.FLAG_ENABLE_JOB_SOURCE_FETCH,
		sources: JOB_SOURCES.map((registered) => {
			const revision = newestTerms.get(registered.id) ?? null;
			// The entry as it stands with the newest terms edit applied (D-088); the registry's own text is kept alongside.
			const entry = withTerms(registered, revision);
			const approval = active.get(entry.id) ?? null;
			const stored = approval
				? { registryId: entry.id, scope: approval.scope, licenceReference: approval.licenceReference }
				: null;
			const decision = canFetchFrom(entry.id, env.FLAG_ENABLE_JOB_SOURCE_FETCH, stored, revision);
			const adapters = adaptersFor(entry.id);
			const credentials = (CREDENTIALS[entry.id] ?? []).map((name) => ({ name, set: Boolean(env[name]) }));
			return {
				id: entry.id,
				label: entry.label,
				kind: entry.kind,
				status: entry.approval.status,
				restrictions: entry.approval.restrictions,
				evidence: entry.approval.evidence.map((item) => ({
					kind: item.kind,
					reference: item.reference,
					date: item.date,
					note: item.note ?? null,
				})),
				attribution: entry.attribution ?? null,
				adapter: entry.technical.adapter,
				termsEditable: isTermsEditable(registered),
				termsEdit: revision
					? (() => {
							const row = termsRows.find((entry_) => entry_.registryId === registered.id);
							return row
								? {
										editedByName: row.editedByName,
										editedAt: row.editedAt.toISOString(),
										note: row.note,
										changedSinceApproval: Boolean(approval && row.editedAt > approval.approvedAt),
									}
								: null;
						})()
					: null,
				registryTerms: {
					status: registered.approval.status,
					restrictions: registered.approval.restrictions,
					evidence: registered.approval.evidence.map((item) => ({
						kind: item.kind,
						reference: item.reference,
						date: item.date,
						note: item.note ?? null,
					})),
					attribution: registered.attribution ?? null,
				},
				termsHistory: termsRows
					.filter((row) => row.registryId === registered.id)
					.slice(0, 10)
					.map((row) => ({
						id: row.id,
						status: row.status,
						note: row.note,
						editedByName: row.editedByName,
						editedAt: row.editedAt.toISOString(),
					})),
				approvable: isApprovable(entry),
				needsLicence: entry.approval.status === "licence-required",
				approval: approval
					? {
							id: approval.id,
							scope: approval.scope,
							licenceReference: approval.licenceReference,
							note: approval.note,
							approvedByName: approval.approvedByName,
							approvedAt: approval.approvedAt.toISOString(),
						}
					: null,
				gate: decision.allowed ? "allowed" : decision.reason,
				credentials,
				boardAdapters: adapters.map((id) => ({ id, example: BOARD_EXAMPLES[id] ?? null })),
				boards: boards
					.filter((board) => adapters.includes(board.adapter as NetworkAdapterId))
					.map((board) => ({
						id: board.id,
						adapter: board.adapter,
						token: board.boardToken ?? "",
						label: board.label,
						pausedAt: iso(board.pausedAt),
						lastStatus: board.lastStatus,
						lastPolledAt: iso(board.lastPolledAt),
						openCount: openCounts.find((row) => row.sourceId === board.id)?.open ?? 0,
						backoffUntil: iso(board.backoffUntil),
						nextPollAt: iso(board.nextPollAt),
						pollIntervalSeconds: board.pollIntervalSeconds,
						consecutiveFailures: board.consecutiveFailures,
						listingCount: openCounts.find((row) => row.sourceId === board.id)?.total ?? 0,
						inUse: inUse.get(board.id) ?? 0,
						createdAt: board.createdAt.toISOString(),
						lastRun: lastRun(board.id),
					})),
			};
		}),
		history: approvals.slice(0, 50).map((row) => ({
			id: row.id,
			registryId: row.registryId,
			label: getJobSource(row.registryId)?.label ?? row.registryId,
			scope: row.scope,
			licenceReference: row.licenceReference,
			approvedByName: row.approvedByName,
			approvedAt: row.approvedAt.toISOString(),
			revokedAt: iso(row.revokedAt),
			revokedByName: row.revokedBy ? (names.get(row.revokedBy) ?? null) : null,
		})),
	};
}

const PROBLEMS = {
	"unknown-source": "That source isn't in the registry.",
	"not-approvable": "This source can't be approved here.",
	"scope-missing": "Say what the approval covers, in a sentence.",
	"licence-missing": "This source needs a licence. Enter the licence or written permission you rely on.",
} as const;

/** Records an operator's approval. Refused when the entry can't be approved, the scope is empty, or a licence is missing. */
export async function approveSource(
	approverId: string,
	input: {
		registryId: string;
		scope: string;
		licenceReference?: string | null | undefined;
		note?: string | null | undefined;
	},
) {
	const registered = getJobSource(input.registryId);
	const entry = registered ? withTerms(registered, (await activeTerms()).get(registered.id)) : undefined;
	const problem = approvalProblem(entry, input);
	if (problem) throw new ORPCError("BAD_REQUEST", { message: PROBLEMS[problem] });
	const [approver] = await db
		.select({ name: tables.user.name })
		.from(tables.user)
		.where(eq(tables.user.id, approverId))
		.limit(1);
	try {
		await db.insert(tables.jobSourceApproval).values({
			registryId: input.registryId,
			scope: input.scope.trim(),
			licenceReference: input.licenceReference?.trim() || null,
			note: input.note?.trim() || null,
			approvedBy: approverId,
			approvedByName: approver?.name.trim().slice(0, 120) || "Operator",
		});
	} catch (error) {
		// The partial unique index allows one active approval per source.
		if (
			(error as { code?: string; cause?: { code?: string } })?.code === "23505" ||
			(error as { cause?: { code?: string } })?.cause?.code === "23505"
		)
			throw new ORPCError("CONFLICT", { message: "This source is already approved. Revoke it first to change it." });
		throw error;
	}
	return { ok: true as const };
}

/** Revokes the active approval. Reads stop at the next tick; stored listings stay as they are. */
export async function revokeSource(userId: string, registryId: string, now = new Date()) {
	const revoked = await db
		.update(tables.jobSourceApproval)
		.set({ revokedAt: now, revokedBy: userId })
		.where(and(eq(tables.jobSourceApproval.registryId, registryId), isNull(tables.jobSourceApproval.revokedAt)))
		.returning({ id: tables.jobSourceApproval.id });
	if (!revoked.length) throw new ORPCError("NOT_FOUND", { message: "This source has no active approval." });
	return { ok: true as const };
}

/** Adds a board (one employer or one search) for an adapter. The adapter's own token rules apply. */
export async function addBoard(input: { adapter: string; token: string; label: string }) {
	const adapter = Object.hasOwn(NETWORK_ADAPTERS, input.adapter)
		? NETWORK_ADAPTERS[input.adapter as NetworkAdapterId]
		: null;
	if (!adapter) throw new ORPCError("BAD_REQUEST", { message: "That reader isn't known." });
	const token = input.token.trim();
	if (!BOARD_TOKEN.test(token) || (adapter.validBoard && !adapter.validBoard(token)))
		throw new ORPCError("BAD_REQUEST", { message: "That board name isn't one this reader accepts." });
	const row = await registerBoard(input.adapter as NetworkAdapterId, token, input.label.trim() || token);
	if (!row) throw new ORPCError("CONFLICT", { message: "That board is already added." });
	return { id: row.id };
}

/**
 * Operator action: read one board now instead of waiting for its schedule. Every gate still applies (approval, reader,
 * operator switch, settings, host budget). A paused or blocked board, a vendor's back-off and another worker's read in
 * progress are respected and explained, never overridden.
 */
export async function readBoardNow(
	sourceId: string,
	deps: Omit<Parameters<typeof pollDueSources>[0] & object, "onlySourceId"> = {},
) {
	const now = deps.now ?? new Date();
	const [board] = await db.select().from(tables.jobSource).where(eq(tables.jobSource.id, sourceId)).limit(1);
	if (!board || board.isSample) throw new ORPCError("NOT_FOUND", { message: "That board isn't there." });
	if (board.pausedAt) throw new ORPCError("CONFLICT", { message: "This board is paused. Resume it first." });
	if (board.lastStatus === "blocked")
		throw new ORPCError("CONFLICT", {
			message: "This board stopped after repeated failures. Resume it once the cause is fixed.",
		});
	if (board.backoffUntil && board.backoffUntil > now)
		throw new ORPCError("CONFLICT", {
			message: `The source asked us to wait. Try again after ${board.backoffUntil.toISOString()}.`,
		});
	const [outcome] = await pollDueSources({ ...deps, now, onlySourceId: sourceId });
	if (!outcome)
		throw new ORPCError("CONFLICT", { message: "Another read of this board is running. Try again shortly." });
	return outcome;
}

/**
 * Operator view: the recorded reads, newest first, for one board or all. The poller keeps the last 50 per board, so
 * this is recent history, not an archive. Holds no vendor text.
 */
export async function sourceRuns(
	input: { sourceId?: string | undefined; outcome?: string | undefined; limit?: number | undefined },
	now = new Date(),
) {
	const filters = [
		eq(tables.jobSource.isSample, false),
		...(input.sourceId ? [eq(tables.jobSourceRun.sourceId, input.sourceId)] : []),
	];
	const rows = await db
		.select({
			run: tables.jobSourceRun,
			board: tables.jobSource.boardToken,
			boardLabel: tables.jobSource.label,
			registryId: tables.jobSource.registryId,
		})
		.from(tables.jobSourceRun)
		.innerJoin(tables.jobSource, eq(tables.jobSource.id, tables.jobSourceRun.sourceId))
		.where(and(...filters, ...(input.outcome ? [eq(tables.jobSourceRun.outcome, input.outcome)] : [])))
		.orderBy(desc(tables.jobSourceRun.startedAt))
		.limit(input.limit ?? 50);
	const day = await db
		.select({ outcome: tables.jobSourceRun.outcome, total: sql<number>`count(*)::integer` })
		.from(tables.jobSourceRun)
		.innerJoin(tables.jobSource, eq(tables.jobSource.id, tables.jobSourceRun.sourceId))
		.where(and(...filters, gte(tables.jobSourceRun.startedAt, new Date(now.getTime() - 86_400_000))))
		.groupBy(tables.jobSourceRun.outcome);
	const count = (outcome: string) => day.find((entry) => entry.outcome === outcome)?.total ?? 0;
	return {
		runs: rows.map(({ run, board, boardLabel, registryId }) => ({
			id: run.id,
			sourceId: run.sourceId,
			board: board ?? "",
			boardLabel,
			registryId,
			startedAt: run.startedAt.toISOString(),
			durationMs: run.durationMs,
			outcome: run.outcome,
			reason: run.reason,
			httpStatus: run.httpStatus,
			bytes: run.bytes,
			entries: run.entries,
			parsed: run.parsed,
			inserted: run.inserted,
			updated: run.updated,
			closed: run.closed,
		})),
		lastDay: {
			total: day.reduce((sum, entry) => sum + entry.total, 0),
			ok: count("ok"),
			partial: count("partial"),
			unchanged: count("unchanged"),
			quarantined: count("quarantined"),
			error: count("error"),
		},
	};
}

/**
 * Per board, how many people have something tied to its listings: a saved, hidden or applied state, or an autopilot
 * item. Removing such a board would delete those with its listings, so it is refused.
 */
async function boardUse(sourceId?: string): Promise<Map<string, number>> {
	const where = sourceId ? sql`where l.source_id = ${sourceId}` : sql``;
	const rows = await db.execute<{ source_id: string; people: number }>(sql`
		select l.source_id, count(distinct u.user_id)::integer as people
		from job_listing l
		join (
			select listing_id, user_id from job_listing_state
			union all
			select listing_id, user_id from autopilot_item
		) u on u.listing_id = l.id
		${where}
		group by l.source_id`);
	return new Map(rows.rows.map((row) => [row.source_id, Number(row.people)]));
}

const findBoard = async (sourceId: string) => {
	const [board] = await db.select().from(tables.jobSource).where(eq(tables.jobSource.id, sourceId)).limit(1);
	if (!board || board.isSample) throw new ORPCError("NOT_FOUND", { message: "That board isn't there." });
	return board;
};

export const MIN_INTERVAL_MINUTES = 15;
export const MAX_INTERVAL_MINUTES = 7 * 24 * 60;

/** Renames a board or changes how often it is read. The next read moves with the new interval. */
export async function updateBoard(
	sourceId: string,
	patch: { label?: string | undefined; intervalMinutes?: number | undefined },
	now = new Date(),
) {
	const board = await findBoard(sourceId);
	const label = patch.label?.trim();
	const seconds =
		patch.intervalMinutes === undefined
			? undefined
			: Math.min(MAX_INTERVAL_MINUTES, Math.max(MIN_INTERVAL_MINUTES, Math.round(patch.intervalMinutes))) * 60;
	const base = board.lastPolledAt ?? now;
	await db
		.update(tables.jobSource)
		.set({
			...(label ? { label: label.slice(0, 120) } : {}),
			...(seconds === undefined
				? {}
				: {
						pollIntervalSeconds: seconds,
						nextPollAt: new Date(Math.max(now.getTime(), base.getTime() + seconds * 1000)),
					}),
		})
		.where(eq(tables.jobSource.id, sourceId));
	return { id: sourceId };
}

/**
 * Stops a board for good without losing anyone's records: it is paused and its open listings are closed, so they
 * leave search and alerts, while saved and applied listings stay with the people who have them.
 */
export async function retireBoard(sourceId: string, now = new Date()) {
	await findBoard(sourceId);
	const closed = await db.transaction(async (tx) => {
		await tx.update(tables.jobSource).set({ pausedAt: now }).where(eq(tables.jobSource.id, sourceId));
		const rows = await tx
			.update(tables.jobListing)
			.set({ status: "closed", closedAt: now, lastCheckedAt: now })
			.where(and(eq(tables.jobListing.sourceId, sourceId), eq(tables.jobListing.status, "open")))
			.returning({ id: tables.jobListing.id });
		return rows.length;
	});
	return { id: sourceId, closed };
}

/**
 * Removes a board with its listings and read history. Refused while anyone has saved, hidden, applied to or queued
 * one of its listings: stop and close the board instead, which keeps their records.
 */
export async function removeBoard(sourceId: string) {
	await findBoard(sourceId);
	const people = (await boardUse(sourceId)).get(sourceId) ?? 0;
	if (people > 0)
		throw new ORPCError("CONFLICT", {
			message: `${people === 1 ? "One person has" : `${people} people have`} saved, applied to or queued listings from this board. Stop and close it instead; that keeps their records.`,
		});
	await db.delete(tables.jobSource).where(eq(tables.jobSource.id, sourceId));
	return { id: sourceId };
}

/**
 * Records an operator's edit of a source's terms (D-088): status (never "permitted"), restrictions, evidence and credit
 * line, with why. The newest edit replaces the registry's text from now on: a prohibited source stops reading at the
 * next tick, and a source made licence-required needs a licence reference on its approval.
 */
export async function updateTerms(
	editorId: string,
	input: {
		registryId: string;
		status: string;
		restrictions: string[];
		evidence: { kind: string; reference: string; date: string; note?: string | null | undefined }[];
		attribution: string | null;
		note: string;
	},
) {
	const entry = getJobSource(input.registryId);
	if (!entry) throw new ORPCError("NOT_FOUND", { message: "That source isn't in the registry." });
	if (!isTermsEditable(entry))
		throw new ORPCError("BAD_REQUEST", { message: "This entry's terms can't be edited here." });
	if (!(EDITABLE_TERMS_STATUSES as readonly string[]).includes(input.status))
		throw new ORPCError("BAD_REQUEST", { message: "Choose not reviewed, licence required or prohibited." });
	for (const item of input.evidence)
		if (!(EVIDENCE_KINDS as readonly string[]).includes(item.kind) || !/^\d{4}-\d{2}-\d{2}$/.test(item.date))
			throw new ORPCError("BAD_REQUEST", { message: "Each piece of evidence needs a kind and the date it was read." });
	const [editor] = await db
		.select({ name: tables.user.name })
		.from(tables.user)
		.where(eq(tables.user.id, editorId))
		.limit(1);
	await db.insert(tables.jobSourceTerms).values({
		registryId: entry.id,
		status: input.status,
		restrictions: input.restrictions.map((line) => line.trim()).filter(Boolean),
		evidence: input.evidence.map((item) => ({
			kind: item.kind,
			reference: item.reference.trim(),
			date: item.date,
			...(item.note?.trim() ? { note: item.note.trim() } : {}),
		})),
		attribution: input.attribution?.trim() || null,
		note: input.note.trim(),
		editedBy: editorId,
		editedByName: editor?.name.trim().slice(0, 120) || "Operator",
	});
	return { ok: true as const };
}
