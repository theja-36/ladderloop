import type { DbOrTx } from "@reactive-resume/db/client";
import type { AutopilotSettings } from "@reactive-resume/schema/autopilot";
import type z from "zod";
import { ORPCError } from "@orpc/client";
import { eq } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import {
	AUTOPILOT_AUTO_SEND_DEFAULTS,
	AUTOPILOT_DEFAULTS,
	AUTOPILOT_FOLLOW_UP_DEFAULTS,
	autopilotSettingsInputSchema,
} from "@reactive-resume/schema/autopilot";

type Row = typeof tables.autopilotSettings.$inferSelect;
type Input = z.infer<typeof autopilotSettingsInputSchema>;

const DEFAULT_QUIET = { enabled: false, start: "22:00", end: "07:00", timezone: "UTC" } as const;

/** The keys that were given: a partial input never writes `undefined` over a saved value. */
const defined = <T extends object>(value: T) =>
	Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as {
		[K in keyof T]-?: Exclude<T[K], undefined>;
	};

const iso = (value: Date | null) => (value ? value.toISOString() : null);

/** What a person sees before they have saved anything: everything off, with the documented defaults. */
export function defaultSettings(): AutopilotSettings {
	return {
		enabled: AUTOPILOT_DEFAULTS.enabled,
		paused: false,
		pausedAt: null,
		maxPerDay: AUTOPILOT_DEFAULTS.maxPerDay,
		minStrength: AUTOPILOT_DEFAULTS.minStrength,
		kinds: [...AUTOPILOT_DEFAULTS.kinds],
		countries: [],
		onlySponsorRegister: AUTOPILOT_DEFAULTS.onlySponsorRegister,
		quietHours: { ...DEFAULT_QUIET },
		excludedEmployers: [],
		template: null,
		autoSend: { ...AUTOPILOT_AUTO_SEND_DEFAULTS },
		followUp: { ...AUTOPILOT_FOLLOW_UP_DEFAULTS },
		linkedinWeekly: false,
		lastRunAt: null,
	};
}

export function toSettings(row: Row | undefined): AutopilotSettings {
	if (!row) return defaultSettings();
	return {
		enabled: row.enabled,
		paused: row.pausedAt !== null,
		pausedAt: iso(row.pausedAt),
		maxPerDay: row.maxPerDay,
		minStrength: row.minStrength as AutopilotSettings["minStrength"],
		kinds: row.kinds as AutopilotSettings["kinds"],
		countries: row.countries,
		onlySponsorRegister: row.onlySponsorRegister,
		quietHours: row.quietHours,
		excludedEmployers: row.excludedEmployers,
		template: (row.template as AutopilotSettings["template"]) ?? null,
		autoSend: { ...AUTOPILOT_AUTO_SEND_DEFAULTS, ...row.autoSend },
		followUp: { ...AUTOPILOT_FOLLOW_UP_DEFAULTS, ...row.followUp },
		linkedinWeekly: row.linkedinWeekly,
		lastRunAt: iso(row.lastRunAt),
	};
}

export async function readSettingsRow(userId: string, client: DbOrTx = db) {
	const [row] = await client.select().from(tables.autopilotSettings).where(eq(tables.autopilotSettings.userId, userId));
	return row;
}

export const getSettings = async (userId: string) => toSettings(await readSettingsRow(userId));

/**
 * What only the person, signed in, may switch on: autopilot itself (D-082), sending by email (D-084) and follow-ups
 * (D-085). Lowering a threshold widens what is sent, so it counts too. Turning anything off is always allowed.
 */
export function widensSending(input: Input, current: AutopilotSettings): boolean {
	const send = input.autoSend;
	const follow = input.followUp;
	return Boolean(
		input.enabled === true ||
		(send?.enabled === true && !current.autoSend.enabled) ||
		(send?.minMatch !== undefined && send.minMatch < current.autoSend.minMatch) ||
		(send?.minFormat !== undefined && send.minFormat < current.autoSend.minFormat) ||
		(follow?.enabled === true && !current.followUp.enabled) ||
		(follow?.afterDays !== undefined && follow.afterDays < current.followUp.afterDays),
	);
}

export async function updateSettings(
	userId: string,
	rawInput: unknown,
	options: { mailConnected?: boolean } = {},
): Promise<AutopilotSettings> {
	const input: Input = autopilotSettingsInputSchema.parse(rawInput);
	const now = new Date();
	if (input.autoSend?.enabled === true && options.mailConnected === false)
		throw new ORPCError("PRECONDITION_FAILED", {
			message: "Connect your Gmail first: applications are sent from your own mailbox.",
		});
	return await db.transaction(async (tx) => {
		// Created on first save; the row's absence means "all defaults, off".
		await tx.insert(tables.autopilotSettings).values({ userId }).onConflictDoNothing();
		const [current] = await tx
			.select()
			.from(tables.autopilotSettings)
			.where(eq(tables.autopilotSettings.userId, userId))
			.for("update");
		if (!current) throw new ORPCError("NOT_FOUND");
		const remove = new Set(input.removeExcludedEmployers ?? []);
		const saved = toSettings(current);
		// A consent is recorded when sending or follow-ups are switched on, and cleared when they are switched off.
		const autoSend = input.autoSend
			? {
					...saved.autoSend,
					...defined(input.autoSend),
					consentAt:
						input.autoSend.enabled === false
							? null
							: input.autoSend.enabled === true && !saved.autoSend.consentAt
								? now.toISOString()
								: saved.autoSend.consentAt,
				}
			: undefined;
		const followUp = input.followUp
			? {
					...saved.followUp,
					...defined(input.followUp),
					consentAt:
						input.followUp.enabled === false
							? null
							: input.followUp.enabled === true && !saved.followUp.consentAt
								? now.toISOString()
								: saved.followUp.consentAt,
				}
			: undefined;
		const [row] = await tx
			.update(tables.autopilotSettings)
			.set({
				...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
				// Turning it on starts from now: listings first seen earlier are never prepared.
				...(input.enabled === true && !current.enabled ? { enabledAt: now } : {}),
				...(input.maxPerDay !== undefined ? { maxPerDay: input.maxPerDay } : {}),
				...(input.minStrength !== undefined ? { minStrength: input.minStrength } : {}),
				...(input.kinds !== undefined ? { kinds: [...new Set(input.kinds)] } : {}),
				...(input.countries !== undefined ? { countries: [...new Set(input.countries)] } : {}),
				...(input.onlySponsorRegister !== undefined ? { onlySponsorRegister: input.onlySponsorRegister } : {}),
				...(input.quietHours !== undefined ? { quietHours: input.quietHours } : {}),
				...(input.template !== undefined ? { template: input.template } : {}),
				...(autoSend ? { autoSend } : {}),
				...(followUp ? { followUp } : {}),
				...(input.linkedinWeekly !== undefined ? { linkedinWeekly: input.linkedinWeekly } : {}),
				...(remove.size
					? { excludedEmployers: current.excludedEmployers.filter((entry) => !remove.has(entry.norm)) }
					: {}),
			})
			.where(eq(tables.autopilotSettings.userId, userId))
			.returning();
		return toSettings(row);
	});
}

/** The kill switch. Takes effect at once: every step of a run re-reads it before it prepares anything. */
export async function setPaused(userId: string, paused: boolean): Promise<AutopilotSettings> {
	const pausedAt = paused ? new Date() : null;
	const [row] = await db
		.insert(tables.autopilotSettings)
		.values({ userId, pausedAt })
		.onConflictDoUpdate({ target: tables.autopilotSettings.userId, set: { pausedAt } })
		.returning();
	return toSettings(row);
}

/** Records an excluded employer, from a rejection with "exclude this employer". The caller holds the user lock. */
export async function excludeEmployer(tx: DbOrTx, userId: string, entry: { norm: string; label: string }) {
	await tx.insert(tables.autopilotSettings).values({ userId }).onConflictDoNothing();
	const [current] = await tx
		.select({ excluded: tables.autopilotSettings.excludedEmployers })
		.from(tables.autopilotSettings)
		.where(eq(tables.autopilotSettings.userId, userId))
		.for("update");
	if (!current || current.excluded.some((existing) => existing.norm === entry.norm)) return;
	await tx
		.update(tables.autopilotSettings)
		.set({
			excludedEmployers: [...current.excluded, { norm: entry.norm, label: entry.label.slice(0, 200) }].slice(-200),
		})
		.where(eq(tables.autopilotSettings.userId, userId));
}
