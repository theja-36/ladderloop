import { applyBillingEvent, configuredBillingProvider, WebhookRejected } from "@reactive-resume/api/features/billing";

const MAX_BODY_BYTES = 256 * 1024;

/**
 * Receives a payment provider's webhook. Authenticity comes only from the adapter's signature check over the raw
 * body: no cookie, token or origin makes a request trusted. With no provider configured the route does not exist
 * (404), so an unconfigured server never looks like it can take payments.
 */
export async function handleBillingWebhook(request: Request, providerId: string): Promise<Response> {
	const headers = { "Cache-Control": "no-store" };
	const provider = configuredBillingProvider();
	if (!provider || provider.id !== providerId) return new Response(null, { status: 404, headers });
	if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES)
		return new Response(null, { status: 413, headers });
	const rawBody = await request.text();
	if (rawBody.length > MAX_BODY_BYTES) return new Response(null, { status: 413, headers });
	try {
		const event = provider.verifyWebhook(rawBody, request.headers);
		const outcome = await applyBillingEvent(event);
		// A redelivery is a success to the provider: it must stop retrying.
		return Response.json({ outcome }, { headers });
	} catch (error) {
		if (error instanceof WebhookRejected) return new Response(null, { status: 400, headers });
		console.error("[billing] Failed to apply a webhook event.", {
			name: error instanceof Error ? error.name : typeof error,
		});
		return new Response(null, { status: 500, headers });
	}
}
