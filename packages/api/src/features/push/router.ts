import z from "zod";
import { env } from "@reactive-resume/env/server";
import { protectedProcedure } from "../../context";
import { resumeMutationRateLimit } from "../../middleware/rate-limit";
import { listDevices, registerDevice, removeDevice, webPushAvailable } from "./service";

const tags = ["Push"];

/**
 * Push endpoints are addresses the browser gives; the server POSTs to them. Only the browsers' own push services are
 * accepted, so a made-up endpoint can never point the server at another host.
 */
const PUSH_HOSTS = [
	"fcm.googleapis.com",
	"android.googleapis.com",
	"updates.push.services.mozilla.com",
	"push.services.mozilla.com",
	"web.push.apple.com",
	"notify.windows.com",
];
export const isPushServiceEndpoint = (value: string) => {
	try {
		const url = new URL(value);
		return (
			url.protocol === "https:" &&
			!url.port &&
			PUSH_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))
		);
	} catch {
		return false;
	}
};

const base64url = z.string().regex(/^[A-Za-z0-9_-]+$/);
const registerInput = z.discriminatedUnion("kind", [
	z.object({
		kind: z.literal("expo"),
		token: z.string().regex(/^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$/, "Not an Expo push token."),
		label: z.string().trim().max(60).default(""),
	}),
	z.object({
		kind: z.literal("web"),
		endpoint: z.string().max(1000).refine(isPushServiceEndpoint, "Not a browser push service address."),
		p256dh: base64url.min(80).max(100),
		auth: base64url.min(16).max(32),
		label: z.string().trim().max(60).default(""),
	}),
]);

const deviceSchema = z.object({
	id: z.string(),
	kind: z.enum(["expo", "web"]),
	label: z.string(),
	createdAt: z.string(),
	lastSentAt: z.string().nullable(),
});

export const pushRouter = {
	config: protectedProcedure
		.route({ method: "GET", path: "/push/config", tags, operationId: "getPushConfig", summary: "Push set-up" })
		.input(z.object({}).optional())
		.output(z.object({ webPublicKey: z.string().nullable() }))
		.handler(() => ({ webPublicKey: webPushAvailable() ? (env.VAPID_PUBLIC_KEY ?? null) : null })),

	devices: protectedProcedure
		.route({
			method: "GET",
			path: "/push/devices",
			tags,
			operationId: "listPushDevices",
			summary: "Devices that receive your notifications",
		})
		.input(z.object({}).optional())
		.output(z.array(deviceSchema))
		.handler(({ context }) => listDevices(context.user.id)),

	register: protectedProcedure
		.route({
			method: "POST",
			path: "/push/devices",
			tags,
			operationId: "registerPushDevice",
			summary: "Turn on notifications for this device",
			description:
				"Notifications say only what happened (new matches, an employer replied) and link into the app; no employer, job or name is sent to the device.",
		})
		.use(resumeMutationRateLimit)
		.input(registerInput)
		.output(deviceSchema)
		.handler(({ context, input }) => registerDevice(context.user.id, input)),

	remove: protectedProcedure
		.route({
			method: "POST",
			path: "/push/devices/remove",
			tags,
			operationId: "removePushDevice",
			summary: "Turn off notifications for a device",
		})
		.input(z.object({ id: z.string().max(64).optional(), target: z.string().max(1000).optional() }))
		.output(z.array(deviceSchema))
		.handler(({ context, input }) => removeDevice(context.user.id, input)),
};
