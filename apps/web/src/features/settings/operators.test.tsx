import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vite-plus/test";
// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { OperatorsSettings } from "./operators";

const api = vi.hoisted(() => ({
	view: vi.fn(),
	mutation: () => ({ mutationFn: async () => ({ ok: true }) }),
}));
vi.mock("@/libs/orpc/client", () => ({
	orpc: {
		operators: {
			view: {
				queryOptions: () => ({ queryKey: ["operators"], queryFn: api.view, retry: false }),
				key: () => ["operators"],
			},
			find: { mutationOptions: api.mutation },
			grant: { mutationOptions: api.mutation },
			revoke: { mutationOptions: api.mutation },
		},
	},
}));

beforeAll(() => {
	i18n.loadAndActivate({ locale: "en-GB", messages: {} });
});

const view = () =>
	render(
		<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
			<I18nProvider i18n={i18n}>
				<OperatorsSettings />
			</I18nProvider>
		</QueryClientProvider>,
	);

const operator = (id: string, overrides: Record<string, unknown> = {}) => ({
	id,
	name: `${id} Fixture`,
	username: id,
	email: `${id}@example.test`,
	twoFactorEnabled: true,
	you: false,
	...overrides,
});

describe("operators settings", () => {
	it("tells a non-operator that only an operator can manage operators", async () => {
		api.view.mockRejectedValueOnce(Object.assign(new Error("Forbidden"), { code: "FORBIDDEN" }));
		view();
		expect(await screen.findByText("Only an operator account can manage operators.")).toBeTruthy();
	});

	it("never offers to remove the last operator, and flags one without two-step sign-in", async () => {
		api.view.mockResolvedValueOnce({
			operators: [operator("ops", { you: true, twoFactorEnabled: false })],
			history: [],
		});
		view();
		const list = await screen.findByTestId("operator-list");
		expect(list.textContent).toContain("You");
		expect(list.textContent).toContain("No two-step sign-in");
		expect((screen.getByRole("button", { name: "Remove" }) as HTMLButtonElement).disabled).toBe(true);
	});

	it("lets an operator remove another when more than one remains, and shows the changes", async () => {
		api.view.mockResolvedValueOnce({
			operators: [operator("alice"), operator("ops", { you: true })],
			history: [
				{
					id: "c1",
					action: "grant",
					targetName: "alice Fixture",
					changedByName: "ops Fixture",
					reason: "Runs the UK sources",
					changedAt: "2026-12-04T10:00:00.000Z",
				},
			],
		});
		view();
		await screen.findByTestId("operator-list");
		for (const button of screen.getAllByRole("button", { name: "Remove" }))
			expect((button as HTMLButtonElement).disabled).toBe(false);
		expect(screen.getByTestId("operator-history").textContent).toContain("ops Fixture made alice Fixture an operator");
	});
});
