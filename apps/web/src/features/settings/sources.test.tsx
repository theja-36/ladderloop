import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vite-plus/test";
// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SourcesSettings } from "./sources";

const api = vi.hoisted(() => ({ admin: vi.fn(), mutation: () => ({ mutationFn: async () => ({ ok: true }) }) }));
vi.mock("@/libs/orpc/client", () => ({
	orpc: {
		discover: {
			sources: {
				admin: {
					queryOptions: () => ({ queryKey: ["source-admin"], queryFn: api.admin, retry: false }),
					key: () => ["source-admin"],
				},
				approve: { mutationOptions: api.mutation },
				revoke: { mutationOptions: api.mutation },
				addBoard: { mutationOptions: api.mutation },
				readNow: { mutationOptions: api.mutation },
				setPaused: { mutationOptions: api.mutation },
			},
		},
	},
}));

beforeAll(() => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
});

const view = () =>
	render(
		<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
			<I18nProvider i18n={i18n}>
				<SourcesSettings />
			</I18nProvider>
		</QueryClientProvider>,
	);

const source = (overrides: Record<string, unknown>) => ({
	id: "jobicy",
	label: "Jobicy (fixture)",
	kind: "licensed-feed",
	status: "unreviewed",
	restrictions: ["Credit the source"],
	evidence: [],
	attribution: null,
	adapter: "available",
	approvable: true,
	needsLicence: false,
	approval: null,
	gate: "not-approved",
	credentials: [],
	boardAdapters: [{ id: "jobicy", example: "uk" }],
	boards: [],
	...overrides,
});

describe("job sources settings", () => {
	it("tells a non-operator that only an operator can manage sources", async () => {
		api.admin.mockRejectedValueOnce(Object.assign(new Error("Forbidden"), { code: "FORBIDDEN" }));
		view();
		expect(await screen.findByText("Only an operator account can manage job sources.")).toBeTruthy();
	});

	it("groups sources by what can be done with them, and says why some can't be approved", async () => {
		api.admin.mockResolvedValueOnce({
			fetchEnabled: false,
			history: [],
			sources: [
				source({}),
				source({
					id: "reed",
					label: "Reed (fixture)",
					approval: {
						id: "a1",
						scope: "Show listings with credit",
						licenceReference: null,
						note: null,
						approvedByName: "Fixture Operator",
						approvedAt: "2026-12-04T10:00:00.000Z",
					},
					gate: "operator-off",
				}),
				source({ id: "arbitrary-url", label: "Any web page", kind: "arbitrary-url", approvable: false }),
			],
		});
		view();
		expect((await screen.findAllByText("Waiting for approval")).length).toBeGreaterThan(0);
		expect(screen.getByRole("button", { name: "Approve…" })).toBeTruthy();
		expect(screen.getByText("Approved here")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Revoke" })).toBeTruthy();
		expect(screen.getByText("Never read, by policy")).toBeTruthy();
		expect(screen.getByTestId("fetch-switch").textContent).toContain("FLAG_ENABLE_JOB_SOURCE_FETCH=true");
	});

	it("gives each board Read now and Pause, and says how its last read went", async () => {
		api.admin.mockResolvedValueOnce({
			fetchEnabled: true,
			history: [],
			sources: [
				source({
					boards: [
						{
							id: "b1",
							adapter: "jobicy",
							token: "uk",
							label: "uk",
							pausedAt: null,
							lastStatus: "ok",
							lastPolledAt: "2026-12-04T10:00:00.000Z",
							openCount: 12,
							backoffUntil: null,
							lastRun: {
								at: "2026-12-04T10:00:00.000Z",
								outcome: "ok",
								reason: null,
								inserted: 12,
								updated: 0,
								closed: 0,
								parsed: 12,
							},
						},
					],
				}),
			],
		});
		view();
		(await screen.findByRole("button", { name: "Details" })).click();
		expect(await screen.findByRole("button", { name: "Read now" })).toBeTruthy();
		expect(screen.getByRole("button", { name: "Pause" })).toBeTruthy();
		expect(screen.getByTestId("board-uk").textContent).toContain("read fine");
	});
});
