import z from "zod";
import { approvePacketSchema, packetSelectionSchema } from "./autofill";

/** A queue keeps several applications moving. It records what was approved and taken; it never submits anything. */
export const QUEUE_LIMITS = { items: 25, takenPerDay: 10 } as const;

export const queueBlockerSchema = z.enum([
	"no-resume",
	"no-address",
	"not-saved",
	"deadline-passed",
	"applied-at-address",
]);
export const queueWarningSchema = z.enum(["manual-site", "no-letter", "applied-same-role"]);
export const queueRefusalSchema = z.enum(["not-found", "not-saved", "queued", "full", "applied-at-address"]);

export const queueItemSchema = z.object({
	id: z.string(),
	applicationId: z.string(),
	company: z.string(),
	role: z.string(),
	targetUrl: z.string().nullable(),
	destination: z.enum(["greenhouse", "lever", "ashby"]).nullable(),
	/** "recorded": the person has since moved the application out of Saved. */
	state: z.enum(["needs-review", "approved", "taken", "recorded"]),
	blockers: z.array(queueBlockerSchema),
	warnings: z.array(queueWarningSchema),
	selection: packetSelectionSchema.nullable(),
	approvedAt: z.date().nullable(),
	takenAt: z.date().nullable(),
});
export const queueEventSchema = z.object({
	id: z.string(),
	action: z.enum(["added", "approved", "taken", "removed", "paused", "resumed"]),
	label: z.string(),
	at: z.date(),
});
export const queueOverviewSchema = z.object({
	paused: z.boolean(),
	takenToday: z.number().int(),
	takenPerDay: z.number().int(),
	items: z.array(queueItemSchema),
	events: z.array(queueEventSchema),
});
export const queueAddSchema = z.strictObject({
	applicationIds: z
		.array(z.string().min(1))
		.min(1)
		.max(QUEUE_LIMITS.items)
		.refine((ids) => new Set(ids).size === ids.length),
});
export const queueAddResultSchema = z.object({
	added: z.number().int(),
	refused: z.array(z.object({ applicationId: z.string(), reason: queueRefusalSchema })),
});
export const queueItemInputSchema = z.strictObject({ itemId: z.string().min(1) });
export const queueApproveSchema = approvePacketSchema.extend({ itemId: z.string().min(1) });
export const queuePauseSchema = z.strictObject({ paused: z.boolean() });

export type QueueOverview = z.infer<typeof queueOverviewSchema>;
export type QueueItem = z.infer<typeof queueItemSchema>;
export type QueueBlocker = z.infer<typeof queueBlockerSchema>;
export type QueueWarning = z.infer<typeof queueWarningSchema>;
export type QueueRefusal = z.infer<typeof queueRefusalSchema>;

/** The same posting address written two ways: tracking parameters and a trailing "apply" step are ignored. */
export function addressKey(address: string | null | undefined): string | null {
	if (!address) return null;
	let url: URL;
	try {
		url = new URL(address);
	} catch {
		return null;
	}
	// A copy of the names: deleting while walking the live list would skip some.
	for (const name of Array.from(url.searchParams.keys()))
		if (/^(?:utm_|fbclid$|gclid$|ref$|source$|lever-source|gh_src$)/i.test(name)) url.searchParams.delete(name);
	url.searchParams.sort();
	const path = url.pathname.replace(/\/+$/, "").replace(/\/(?:apply|application)$/i, "");
	return `${url.host.toLowerCase()}${path}${url.search}`;
}
