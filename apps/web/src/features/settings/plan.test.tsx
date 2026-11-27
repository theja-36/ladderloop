import { render, screen, waitFor } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PlanSettings } from "./plan";

const api = vi.hoisted(() => ({ status: vi.fn(), credits: vi.fn() }));
vi.mock("@/libs/orpc/client", () => ({
	orpc: {
		ai: { credits: { queryOptions: () => ({ queryKey: ["credits"], queryFn: api.credits, retry: false }) } },
		billing: { status: { queryOptions: () => ({ queryKey: ["billing-status"], queryFn: api.status, retry: false }) } },
	},
}));

beforeAll(() => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
});

const base = {
	configured: false,
	checkoutAvailable: false,
	plan: { id: "standard", label: "Standard" },
	entitlements: { aiRequestsPerWeek: 0, source: "default" },
	subscription: null,
	aiRequestsThisWeek: 3,
};

const view = () =>
	render(
		<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
			<I18nProvider i18n={i18n}>
				<PlanSettings />
			</I18nProvider>
		</QueryClientProvider>,
	);

const noLimit = { allowance: null, used: 4, resetsAt: "2026-12-01T00:00:00.000Z", categories: [] };

beforeEach(() => {
	api.status.mockReset();
	api.credits.mockReset().mockResolvedValue(noLimit);
});

describe("plan settings", () => {
	it("says billing isn't set up, offers no way to buy, and states that no limit is set", async () => {
		api.status.mockResolvedValue(base);
		view();
		expect((await screen.findByTestId("billing-availability")).textContent).toBe("Billing isn't set up on this server");
		expect(screen.getByTestId("plan-name").textContent).toBe("Standard");
		expect(screen.getByTestId("plan-allowance").textContent).toContain("No limit is set on this server");
		expect(screen.queryByRole("button", { name: /buy|subscribe|upgrade|checkout/i })).toBeNull();
		expect(screen.queryByRole("link", { name: /buy|subscribe|upgrade|checkout/i })).toBeNull();
		expect(document.body.textContent).not.toMatch(/\$|€|£|price|per month|free trial/i);
	});

	it("says no credit limit is set, and shows what is left when one is", async () => {
		api.status.mockResolvedValue(base);
		view();
		expect((await screen.findByTestId("credit-summary")).textContent).toContain("No credit limit is set");
	});

	it("shows the credits left and never a price", async () => {
		api.status.mockResolvedValue(base);
		api.credits.mockResolvedValue({
			...noLimit,
			allowance: 100,
			used: 7,
			categories: [{ category: "standard", weight: 3, requests: 2, credits: 6 }],
		});
		view();
		expect((await screen.findByTestId("credit-summary")).textContent).toContain("93 of 100 credits left");
		expect(screen.getByRole("progressbar", { name: "Credits used" })).toHaveAttribute("aria-valuenow", "7");
		expect(document.body.textContent).not.toMatch(/\$|€|£|price/i);
	});

	it("shows the allowance and the week in UTC when a limit is set", async () => {
		api.status.mockResolvedValue({ ...base, entitlements: { aiRequestsPerWeek: 20, source: "default" } });
		view();
		expect((await screen.findByTestId("plan-allowance")).textContent).toContain("3 used of 20");
		expect(screen.getByTestId("plan-allowance").textContent).toContain("UTC");
	});

	it("does not claim checkout works when a provider is configured but cannot start one", async () => {
		api.status.mockResolvedValue({ ...base, configured: true, checkoutAvailable: false });
		view();
		expect((await screen.findByTestId("billing-availability")).textContent).toBe("Checkout isn't available yet");
	});

	it.each([
		["active", "Active"],
		["trialing", "In a trial"],
		["past_due", "Payment is overdue"],
		["canceled", "Canceled; the standard plan applies"],
	] as const)("describes a %s subscription plainly", async (state, text) => {
		api.status.mockResolvedValue({
			...base,
			configured: true,
			plan: { id: "extended", label: "Extended" },
			entitlements: { aiRequestsPerWeek: 50, source: "subscription" },
			subscription: {
				status: state,
				planId: "extended",
				currentPeriodEnd: new Date("2026-12-18T00:00:00Z"),
				cancelAtPeriodEnd: state === "active",
			},
		});
		view();
		expect((await screen.findByTestId("billing-state")).textContent).toContain(text);
		expect(screen.getByTestId("plan-name").textContent).toBe("Extended");
	});

	it("shows an error with a retry, never a made-up plan", async () => {
		api.status.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(base);
		view();
		expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load your plan.");
		screen.getByRole("button", { name: "Try again" }).click();
		await waitFor(() => expect(screen.getByTestId("plan-name")).toBeTruthy());
	});
});
