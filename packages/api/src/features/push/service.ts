import { and, eq, sql } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { env } from "@reactive-resume/env/server";
import { sendWebPush } from "./web-push";

/**
 * Push to a person's phones and browsers. A message names a kind and a link inside the app, never an employer, a
 * job or a name: the words on the lock screen are fixed per kind (the phone app and the service worker hold them), so
 * nothing private shows on a locked device. Devices the push service reports gone are deleted; others that keep
 * failing are dropped after a few tries.
 */
export const PUSH_KINDS = ["matches", "autopilot", "reply", "followup"] as const;
export type PushKind = (typeof PUSH_KINDS)[number];

export type PushMessage = { kind: PushKind; count?: number; url: string };

/** The words shown, in English for the phone (the service worker has the same list). Kept free of personal details. */
export const PUSH_TEXT: Record<PushKind, { title: string; body: (count: number) => string }> = {
	matches: {
		title: "New matches",
		body: (count) => (count === 1 ? "1 new job matches your search." : `${count} new jobs match your searches.`),
	},
	autopilot: {
		title: "Ready for you",
		body: (count) =>
			count === 1 ? "1 application is ready for your review." : `${count} applications are ready for your review.`,
	},
	reply: { title: "An employer replied", body: () => "Open the app to read it." },
	followup: { title: "Follow-up sent", body: () => "One polite follow-up was sent, as you allowed." },
};

const MAX_FAILURES = 5;
const EXPO_URL = "https://exp.host/--/api/v2/push/send";

export type PushDeps = { fetcher?: typeof fetch; now?: Date };

const vapid = () =>
	env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT
		? { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT }
		: null;

export const webPushAvailable = () => vapid() !== null;

async function sendExpo(
	token: string,
	message: PushMessage,
	fetcher: typeof fetch,
): Promise<"sent" | "gone" | "failed"> {
	const text = PUSH_TEXT[message.kind];
	const response = await fetcher(EXPO_URL, {
		method: "POST",
		headers: {
			"content-type": "application/json",
			accept: "application/json",
			...(env.EXPO_ACCESS_TOKEN ? { authorization: `Bearer ${env.EXPO_ACCESS_TOKEN}` } : {}),
		},
		body: JSON.stringify([
			{
				to: token,
				title: text.title,
				body: text.body(message.count ?? 1),
				data: { url: message.url, kind: message.kind },
				sound: "default",
			},
		]),
		redirect: "error",
		signal: AbortSignal.timeout(10_000),
	}).catch(() => null);
	if (!response?.ok) return "failed";
	const body = (await response.json().catch(() => null)) as {
		data?: { status?: string; details?: { error?: string } }[];
	} | null;
	const ticket = body?.data?.[0];
	if (ticket?.status === "ok") return "sent";
	return ticket?.details?.error === "DeviceNotRegistered" ? "gone" : "failed";
}

/** Sends one message to every device the person turned push on for. Returns how many accepted it. */
export async function sendPush(userId: string, message: PushMessage, deps: PushDeps = {}): Promise<number> {
	const fetcher = deps.fetcher ?? fetch;
	const now = deps.now ?? new Date();
	const devices = await db.select().from(tables.pushSubscription).where(eq(tables.pushSubscription.userId, userId));
	let accepted = 0;
	for (const device of devices) {
		let result: "sent" | "gone" | "failed";
		if (device.kind === "expo") result = await sendExpo(device.target, message, fetcher);
		else {
			const keys = vapid();
			if (!keys || !device.p256dh || !device.auth) continue;
			result = await sendWebPush(
				{ endpoint: device.target, p256dh: device.p256dh, auth: device.auth },
				{ kind: message.kind, count: message.count ?? 1, url: message.url },
				keys,
				fetcher,
				now,
			);
		}
		if (result === "sent") {
			accepted++;
			await db
				.update(tables.pushSubscription)
				.set({ failures: 0, lastSentAt: now })
				.where(eq(tables.pushSubscription.id, device.id));
		} else if (result === "gone" || device.failures + 1 >= MAX_FAILURES)
			await db.delete(tables.pushSubscription).where(eq(tables.pushSubscription.id, device.id));
		else
			await db
				.update(tables.pushSubscription)
				.set({ failures: sql`${tables.pushSubscription.failures} + 1` })
				.where(eq(tables.pushSubscription.id, device.id));
	}
	return accepted;
}

// --- subscriptions --------------------------------------------------------------------------------------------------

export type PushDevice = {
	id: string;
	kind: "expo" | "web";
	label: string;
	createdAt: string;
	lastSentAt: string | null;
};

const toDevice = (row: typeof tables.pushSubscription.$inferSelect): PushDevice => ({
	id: row.id,
	kind: row.kind as PushDevice["kind"],
	label: row.label,
	createdAt: row.createdAt.toISOString(),
	lastSentAt: row.lastSentAt?.toISOString() ?? null,
});

export async function listDevices(userId: string) {
	const rows = await db.select().from(tables.pushSubscription).where(eq(tables.pushSubscription.userId, userId));
	return rows.map(toDevice);
}

/**
 * Adds or refreshes this device for the signed-in person. A device moves to whoever signs in on it: a target held by
 * another account is removed there first, so one phone never receives two people's notices.
 */
export async function registerDevice(
	userId: string,
	input:
		| { kind: "expo"; token: string; label: string }
		| { kind: "web"; endpoint: string; p256dh: string; auth: string; label: string },
) {
	const target = input.kind === "expo" ? input.token : input.endpoint;
	return await db.transaction(async (tx) => {
		await tx.delete(tables.pushSubscription).where(eq(tables.pushSubscription.target, target));
		const [row] = await tx
			.insert(tables.pushSubscription)
			.values({
				userId,
				kind: input.kind,
				target,
				p256dh: input.kind === "web" ? input.p256dh : null,
				auth: input.kind === "web" ? input.auth : null,
				label: input.label,
			})
			.returning();
		if (!row) throw new Error("Could not save the device.");
		return toDevice(row);
	});
}

/** Removes one of the person's own devices, by id or by its token/endpoint (sign-out on that device). */
export async function removeDevice(userId: string, input: { id?: string | undefined; target?: string | undefined }) {
	if (!input.id && !input.target) return listDevices(userId);
	await db
		.delete(tables.pushSubscription)
		.where(
			and(
				eq(tables.pushSubscription.userId, userId),
				input.id ? eq(tables.pushSubscription.id, input.id) : eq(tables.pushSubscription.target, input.target ?? ""),
			),
		);
	return listDevices(userId);
}
