import z from "zod";

/** Settings, Operators (D-089): who holds the admin role, and every change to it. */
export const operatorsViewSchema = z.strictObject({
	operators: z.array(
		z.strictObject({
			id: z.string(),
			name: z.string(),
			username: z.string(),
			email: z.string(),
			twoFactorEnabled: z.boolean(),
			/** The signed-in operator's own row. */
			you: z.boolean(),
		}),
	),
	history: z.array(
		z.strictObject({
			id: z.string(),
			action: z.enum(["grant", "revoke"]),
			targetName: z.string(),
			changedByName: z.string(),
			reason: z.string(),
			changedAt: z.string(),
		}),
	),
});
export type OperatorsView = z.infer<typeof operatorsViewSchema>;

export const findAccountInputSchema = z.strictObject({
	/** An exact email address or username; nothing is listed or searched by part of a name. */
	query: z.string().trim().min(2).max(200),
});

export const foundAccountSchema = z
	.strictObject({
		id: z.string(),
		name: z.string(),
		username: z.string(),
		/** Shown masked (a•••@example.com): enough to recognise, not to collect. */
		emailMasked: z.string(),
		emailVerified: z.boolean(),
		isOperator: z.boolean(),
		/** Banned now (a ban whose end has passed counts as lifted). */
		banned: z.boolean(),
	})
	.nullable();

export const operatorChangeInputSchema = z.strictObject({
	userId: z.string().min(1).max(64),
	/** Why: who asked, or what the person will do. Kept with the change. */
	reason: z.string().trim().min(10).max(400),
});

/** Settings, Banned accounts (D-090): accounts that can't sign in or use the API, and every ban and lift. */
export const bansViewSchema = z.strictObject({
	banned: z.array(
		z.strictObject({
			id: z.string(),
			name: z.string(),
			username: z.string(),
			emailMasked: z.string(),
			/** From the latest ban in the record; null for a ban made before the record existed. */
			reason: z.string().nullable(),
			bannedByName: z.string().nullable(),
			bannedAt: z.string().nullable(),
			/** When the ban ends by itself; null means until an operator lifts it. */
			expiresAt: z.string().nullable(),
		}),
	),
	history: z.array(
		z.strictObject({
			id: z.string(),
			action: z.enum(["ban", "lift"]),
			targetName: z.string(),
			changedByName: z.string(),
			reason: z.string(),
			expiresAt: z.string().nullable(),
			changedAt: z.string(),
		}),
	),
});
export type BansView = z.infer<typeof bansViewSchema>;

/** The longest a ban with an end date may run; longer than that, ban until lifted. */
export const MAX_BAN_DAYS = 365;

export const banInputSchema = z.strictObject({
	userId: z.string().min(1).max(64),
	/** Why, for other operators. Never shown to the banned person. */
	reason: z.string().trim().min(10).max(400),
	/** Whole days until the ban ends by itself; leave out to ban until an operator lifts it. */
	days: z.number().int().min(1).max(MAX_BAN_DAYS).optional(),
});

/** Settings, Audit log (D-091): what operators did, newest first, from every operator record. */
export const AUDIT_CATEGORIES = ["roles", "bans", "sources", "boards", "registers"] as const;
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];

export const AUDIT_KINDS = [
	"operator.grant",
	"operator.revoke",
	"account.ban",
	"account.lift",
	"source.approve",
	"source.revoke",
	"source.terms",
	"board.add",
	"board.update",
	"board.retire",
	"board.remove",
	"board.read",
	"board.pause",
	"board.resume",
	"register.import",
	"register.remove",
] as const;

export const auditLogInputSchema = z.strictObject({
	category: z.enum(AUDIT_CATEGORIES).optional(),
	/** The `nextCursor` of the page before; leave out for the newest entries. */
	cursor: z
		.string()
		.max(200)
		.regex(/^\d{1,20}~[a-z]+:[A-Za-z0-9_-]{1,64}$/)
		.optional(),
});

export const auditLogSchema = z.strictObject({
	entries: z.array(
		z.strictObject({
			id: z.string(),
			kind: z.enum(AUDIT_KINDS),
			at: z.string(),
			/** The operator's name as it was; null when the record doesn't say who. */
			actorName: z.string().nullable(),
			/** What it was done to: an account, a source, a board or a register. */
			subject: z.string(),
			/** The reason, note or scope the operator gave, or a reader outcome. */
			detail: z.string().nullable(),
			/** Lines imported or removed, listings closed, or a board's new interval in minutes. */
			count: z.number().nullable(),
			/** When a ban ends by itself. */
			until: z.string().nullable(),
		}),
	),
	nextCursor: z.string().nullable(),
});
export type AuditLog = z.infer<typeof auditLogSchema>;
