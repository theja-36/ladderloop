import type { AuditCategory, AuditLog } from "@reactive-resume/schema/operators";
import type { SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { and, desc, eq, inArray, isNotNull, like, sql } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { getJobSource } from "@reactive-resume/schema/job-sources";
import { nameOf } from "./service";

/**
 * The operator audit log (D-091): one newest-first list over every operator record. Roles and bans, source approvals
 * and terms, and sponsor register imports each keep their own table; board actions, reads started by hand and register
 * removals go to `operator_action`. Nothing here is written by the log itself except through `recordOperatorAction`.
 */

export type OperatorActionKind =
	| "board.add"
	| "board.update"
	| "board.retire"
	| "board.remove"
	| "board.read"
	| "board.pause"
	| "board.resume"
	| "register.remove";

/** Records an action after it succeeded. Subjects name a board or register, never a person's data. */
export async function recordOperatorAction(
	actorId: string,
	kind: OperatorActionKind,
	subject: string,
	detail?: string | number | null,
) {
	await db.insert(tables.operatorAction).values({
		kind,
		subject: subject.slice(0, 200),
		detail: detail === undefined || detail === null ? null : String(detail).slice(0, 200),
		actorId,
		actorName: await nameOf(actorId),
	});
}

/** "Label (reader)" for a board, read before the action so a removed board still has a name. */
export async function boardSubject(sourceId: string) {
	const [row] = await db
		.select({ label: tables.jobSource.label, adapter: tables.jobSource.adapter })
		.from(tables.jobSource)
		.where(eq(tables.jobSource.id, sourceId))
		.limit(1);
	return row ? `${row.label} (${row.adapter})` : sourceId;
}

type Entry = AuditLog["entries"][number];
type Cursor = { micros: string; id: string };

const PAGE = 50;

const sourceName = (registryId: string) => getJobSource(registryId)?.label ?? registryId;

const asCount = (value: string | null) => {
	if (value === null || !/^\d+$/.test(value)) return null;
	return Number(value);
};

function parseCursor(cursor: string | undefined): Cursor | null {
	if (!cursor) return null;
	const at = cursor.indexOf("~");
	return { micros: cursor.slice(0, at), id: cursor.slice(at + 1) };
}

/** Microseconds since the epoch, as text, so the cursor keeps the database's full precision. */
const micros = (column: AnyPgColumn) => sql<string>`(extract(epoch from ${column}) * 1000000)::bigint::text`;

/**
 * Keyset paging over (time, prefixed id), newest first. The prefix makes ids from different tables comparable, so the
 * merged list has one order and no entry is skipped or repeated between pages, even when two share a microsecond.
 */
function page(prefix: string, at: AnyPgColumn, id: AnyPgColumn, cursor: Cursor | null) {
	// Byte order ("C"), the same order the merge below uses, whatever the database's default collation.
	const key = sql`(${prefix} || ${id}) collate "C"`;
	const where: SQL | undefined = cursor
		? sql`((extract(epoch from ${at}) * 1000000)::bigint, ${key}) < (${cursor.micros}::bigint, ${cursor.id} collate "C")`
		: undefined;
	return { where, order: [desc(sql`(extract(epoch from ${at}) * 1000000)::bigint`), desc(key)] as const };
}

type Sourced = Entry & { micros: string };

async function roles(cursor: Cursor | null): Promise<Sourced[]> {
	const t = tables.operatorRoleChange;
	const p = page("role:", t.changedAt, t.id, cursor);
	const rows = await db
		.select({ row: t, micros: micros(t.changedAt) })
		.from(t)
		.where(p.where)
		.orderBy(...p.order)
		.limit(PAGE + 1);
	return rows.map(({ row, micros }) => ({
		id: `role:${row.id}`,
		micros,
		kind: row.action === "revoke" ? "operator.revoke" : "operator.grant",
		at: row.changedAt.toISOString(),
		actorName: row.changedByName,
		subject: row.targetName,
		detail: row.reason,
		count: null,
		until: null,
	}));
}

async function bans(cursor: Cursor | null): Promise<Sourced[]> {
	const t = tables.accountBanChange;
	const p = page("ban:", t.changedAt, t.id, cursor);
	const rows = await db
		.select({ row: t, micros: micros(t.changedAt) })
		.from(t)
		.where(p.where)
		.orderBy(...p.order)
		.limit(PAGE + 1);
	return rows.map(({ row, micros }) => ({
		id: `ban:${row.id}`,
		micros,
		kind: row.action === "lift" ? "account.lift" : "account.ban",
		at: row.changedAt.toISOString(),
		actorName: row.changedByName,
		subject: row.targetName,
		detail: row.reason,
		count: null,
		until: row.expiresAt?.toISOString() ?? null,
	}));
}

async function sources(cursor: Cursor | null): Promise<Sourced[]> {
	const a = tables.jobSourceApproval;
	const approved = page("approve:", a.approvedAt, a.id, cursor);
	const revoked = page("revoke:", a.revokedAt, a.id, cursor);
	const t = tables.jobSourceTerms;
	const edited = page("terms:", t.editedAt, t.id, cursor);
	const [approvals, revocations, terms] = await Promise.all([
		db
			.select({ row: a, micros: micros(a.approvedAt) })
			.from(a)
			.where(approved.where)
			.orderBy(...approved.order)
			.limit(PAGE + 1),
		db
			.select({ row: a, micros: micros(a.revokedAt) })
			.from(a)
			.where(and(isNotNull(a.revokedAt), revoked.where))
			.orderBy(...revoked.order)
			.limit(PAGE + 1),
		db
			.select({ row: t, micros: micros(t.editedAt) })
			.from(t)
			.where(edited.where)
			.orderBy(...edited.order)
			.limit(PAGE + 1),
	]);
	// Revocations record who by id only; the name is looked up now and is missing for a deleted account.
	const revokers = [...new Set(revocations.flatMap(({ row }) => (row.revokedBy ? [row.revokedBy] : [])))];
	const names = new Map(
		revokers.length
			? (
					await db
						.select({ id: tables.user.id, name: tables.user.name })
						.from(tables.user)
						.where(inArray(tables.user.id, revokers))
				).map((row) => [row.id, row.name.trim().slice(0, 120) || "Operator"])
			: [],
	);
	return [
		...approvals.map(({ row, micros }) => ({
			id: `approve:${row.id}`,
			micros,
			kind: "source.approve" as const,
			at: row.approvedAt.toISOString(),
			actorName: row.approvedByName,
			subject: sourceName(row.registryId),
			detail: row.scope,
			count: null,
			until: null,
		})),
		...revocations.map(({ row, micros }) => ({
			id: `revoke:${row.id}`,
			micros,
			kind: "source.revoke" as const,
			at: (row.revokedAt ?? row.approvedAt).toISOString(),
			actorName: row.revokedBy ? (names.get(row.revokedBy) ?? null) : null,
			subject: sourceName(row.registryId),
			detail: null,
			count: null,
			until: null,
		})),
		...terms.map(({ row, micros }) => ({
			id: `terms:${row.id}`,
			micros,
			kind: "source.terms" as const,
			at: row.editedAt.toISOString(),
			actorName: row.editedByName,
			subject: sourceName(row.registryId),
			detail: row.note,
			count: null,
			until: null,
		})),
	];
}

async function actions(prefix: "board." | "register.", cursor: Cursor | null): Promise<Sourced[]> {
	const t = tables.operatorAction;
	const p = page("action:", t.at, t.id, cursor);
	const rows = await db
		.select({ row: t, micros: micros(t.at) })
		.from(t)
		.where(and(like(t.kind, `${prefix}%`), p.where))
		.orderBy(...p.order)
		.limit(PAGE + 1);
	return rows.map(({ row, micros }) => {
		const kind = row.kind as OperatorActionKind;
		const counted = kind === "board.update" || kind === "board.retire" || kind === "register.remove";
		return {
			id: `action:${row.id}`,
			micros,
			kind,
			at: row.at.toISOString(),
			actorName: row.actorName,
			subject: row.subject,
			detail: counted ? null : row.detail,
			count: counted ? asCount(row.detail) : null,
			until: null,
		};
	});
}

async function registers(cursor: Cursor | null): Promise<Sourced[]> {
	const t = tables.sponsorRegisterImport;
	const p = page("import:", t.importedAt, t.id, cursor);
	const [imports, removals] = await Promise.all([
		db
			.select({ row: t, micros: micros(t.importedAt) })
			.from(t)
			.where(p.where)
			.orderBy(...p.order)
			.limit(PAGE + 1),
		actions("register.", cursor),
	]);
	return [
		...imports.map(({ row, micros }) => ({
			id: `import:${row.id}`,
			micros,
			kind: "register.import" as const,
			at: row.importedAt.toISOString(),
			actorName: row.importedByName,
			subject: `${row.registerName} (${row.market})`,
			detail: row.fileName,
			count: row.imported,
			until: null,
		})),
		...removals,
	];
}

const READERS: Record<AuditCategory, (cursor: Cursor | null) => Promise<Sourced[]>> = {
	roles,
	bans,
	sources,
	boards: (cursor) => actions("board.", cursor),
	registers,
};

/** One page of the log, newest first, for one category or all of them. */
export async function auditLog(input: { category?: AuditCategory | undefined; cursor?: string | undefined }) {
	const cursor = parseCursor(input.cursor);
	const readers = input.category ? [READERS[input.category]] : Object.values(READERS);
	const all = (await Promise.all(readers.map((read) => read(cursor)))).flat();
	all.sort((left, right) => {
		const byTime = BigInt(right.micros) - BigInt(left.micros);
		if (byTime !== 0n) return byTime > 0n ? 1 : -1;
		// Ids are ASCII, so code-unit order here matches the database's "C" order.
		return left.id < right.id ? 1 : left.id > right.id ? -1 : 0;
	});
	const entries = all.slice(0, PAGE);
	const last = entries.at(-1);
	return {
		entries: entries.map(({ micros: _micros, ...entry }) => entry),
		nextCursor: all.length > PAGE && last ? `${last.micros}~${last.id}` : null,
	};
}
