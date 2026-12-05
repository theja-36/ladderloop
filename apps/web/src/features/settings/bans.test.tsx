import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vite-plus/test";
// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BansSettings } from "./bans";

const api = vi.hoisted(() => ({
	view: vi.fn(),
	find: vi.fn(),
	ban: vi.fn(async (_input: unknown) => ({ ok: true })),
	lift: vi.fn(async (_input: unknown) => ({ ok: true })),
}));
vi.mock("@/libs/orpc/client", () => ({
	orpc: {
		operators: {
			find: { mutationOptions: () => ({ mutationFn: api.find }) },
			bans: {
				view: {
					queryOptions: () => ({ queryKey: ["bans"], queryFn: api.view, retry: false }),
					key: () => ["bans"],
				},
				ban: { mutationOptions: () => ({ mutationFn: api.ban }) },
				lift: { mutationOptions: () => ({ mutationFn: api.lift }) },
			},
		},
	},
}));

beforeAll(() => {
	i18n.loadAndActivate({ locale: "en-GB", messages: {} });
});
afterEach(() => {
	vi.unstubAllGlobals();
	api.ban.mockClear();
	api.lift.mockClear();
});

const view = () =>
	render(
		<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
			<I18nProvider i18n={i18n}>
				<BansSettings />
			</I18nProvider>
		</QueryClientProvider>,
	);

const found = (overrides: Record<string, unknown> = {}) => ({
	id: "mallory",
	name: "Mallory Fixture",
	username: "mallory",
	emailMasked: "m•••@example.test",
	emailVerified: true,
	isOperator: false,
	banned: false,
	...overrides,
});

const findAccount = async (query: string) => {
	fireEvent.change(await screen.findByLabelText("Exact email address or username"), { target: { value: query } });
	fireEvent.click(screen.getByRole("button", { name: "Find" }));
	return screen.findByTestId("found-account");
};

describe("banned accounts settings", () => {
	it("tells a non-operator that only an operator can manage banned accounts", async () => {
		api.view.mockRejectedValueOnce(Object.assign(new Error("Forbidden"), { code: "FORBIDDEN" }));
		view();
		expect(await screen.findByText("Only an operator account can manage banned accounts.")).toBeTruthy();
	});

	it("lists banned accounts with who banned them, why and until when, and the changes", async () => {
		api.view.mockResolvedValueOnce({
			banned: [
				{
					id: "mallory",
					name: "Mallory Fixture",
					username: "mallory",
					emailMasked: "m•••@example.test",
					reason: "Posted fake job adverts twice",
					bannedByName: "Ops Person",
					bannedAt: "2026-12-05T09:00:00.000Z",
					expiresAt: null,
				},
			],
			history: [
				{
					id: "c1",
					action: "ban",
					targetName: "Mallory Fixture",
					changedByName: "Ops Person",
					reason: "Posted fake job adverts twice",
					expiresAt: null,
					changedAt: "2026-12-05T09:00:00.000Z",
				},
			],
		});
		view();
		const list = await screen.findByTestId("banned-list");
		expect(list.textContent).toContain("Mallory Fixture");
		expect(list.textContent).toContain("Until lifted");
		expect(list.textContent).toContain("Posted fake job adverts twice");
		expect(screen.getByTestId("ban-history").textContent).toContain("Ops Person banned Mallory Fixture until lifted");
	});

	it("lifts a ban only with a reason of at least 10 characters", async () => {
		api.view.mockResolvedValue({
			banned: [
				{
					id: "mallory",
					name: "Mallory Fixture",
					username: "mallory",
					emailMasked: "m•••@example.test",
					reason: null,
					bannedByName: null,
					bannedAt: null,
					expiresAt: "2026-12-12T09:00:00.000Z",
				},
			],
			history: [],
		});
		view();
		expect(await screen.findByText("Banned before bans were recorded here.")).toBeTruthy();
		const prompt = vi.fn().mockReturnValueOnce("short");
		vi.stubGlobal("prompt", prompt);
		fireEvent.click(screen.getByRole("button", { name: "Lift ban" }));
		expect(api.lift).not.toHaveBeenCalled();
		prompt.mockReturnValueOnce("Appeal accepted on review");
		fireEvent.click(screen.getByRole("button", { name: "Lift ban" }));
		await waitFor(() => expect(api.lift).toHaveBeenCalled());
		expect(api.lift.mock.calls[0]?.[0]).toEqual({ userId: "mallory", reason: "Appeal accepted on review" });
	});

	it("never offers to ban an operator or an account already banned", async () => {
		api.view.mockResolvedValue({ banned: [], history: [] });
		view();
		expect(await screen.findByText("No account is banned.")).toBeTruthy();
		api.find.mockResolvedValueOnce(found({ isOperator: true }));
		expect((await findAccount("ops")).textContent).toContain("Remove the operator role in Operators first.");
		expect(screen.queryByRole("button", { name: "Ban account" })).toBeNull();
		api.find.mockResolvedValueOnce(found({ banned: true }));
		expect((await findAccount("mallory")).textContent).toContain("already banned");
		expect(screen.queryByRole("button", { name: "Ban account" })).toBeNull();
	});

	it("bans for a chosen length after confirming, with the reason", async () => {
		api.view.mockResolvedValue({ banned: [], history: [] });
		view();
		api.find.mockResolvedValueOnce(found());
		await findAccount("mallory@example.test");
		const button = screen.getByRole("button", { name: "Ban account" }) as HTMLButtonElement;
		expect(button.disabled).toBe(true);
		fireEvent.change(screen.getByLabelText("Why (seen by operators only)"), {
			target: { value: "Posted fake job adverts twice" },
		});
		fireEvent.change(screen.getByLabelText("For how long"), { target: { value: "7" } });
		const confirm = vi.fn().mockReturnValueOnce(false);
		vi.stubGlobal("confirm", confirm);
		fireEvent.click(button);
		expect(api.ban).not.toHaveBeenCalled();
		confirm.mockReturnValueOnce(true);
		fireEvent.click(button);
		await waitFor(() => expect(api.ban).toHaveBeenCalled());
		expect(confirm.mock.calls[1]?.[0]).toContain("7 days");
		expect(api.ban.mock.calls[0]?.[0]).toEqual({
			userId: "mallory",
			reason: "Posted fake job adverts twice",
			days: 7,
		});
	});
});
