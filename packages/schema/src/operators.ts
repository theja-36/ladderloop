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
	})
	.nullable();

export const operatorChangeInputSchema = z.strictObject({
	userId: z.string().min(1).max(64),
	/** Why: who asked, or what the person will do. Kept with the change. */
	reason: z.string().trim().min(10).max(400),
});
