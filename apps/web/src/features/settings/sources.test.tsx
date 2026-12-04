import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vite-plus/test";
// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SourcesSettings } from "./sources";

const api = vi.hoisted(() => ({
	admin: vi.fn(),
	runs: vi.fn(async (_input: unknown): Promise<unknown> => ({
		runs: [],
		lastDay: { total: 0, ok: 0, partial: 0, unchanged: 0, quarantined: 0, error: 0 },
	})),
	mutation: () => ({ mutationFn: async () => ({ ok: true }) }),
}));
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
				updateTerms: { mutationOptions: api.mutation },
				addBoard: { mutationOptions: api.mutation },
				readNow: { mutationOptions: api.mutation },
				updateBoard: { mutationOptions: api.mutation },
				retireBoard: { mutationOptions: api.mutation },
				removeBoard: { mutationOptions: api.mutation },
				runs: {
					queryOptions: ({ input }: { input: unknown }) => ({
						queryKey: ["source-runs", input],
						queryFn: () => api.runs(input),
						retry: false,
					}),
				},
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
	termsEditable: true,
	termsEdit: null,
	registryTerms: { status: "unreviewed", restrictions: ["Credit the source"], evidence: [], attribution: null },
	termsHistory: [],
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
							nextPollAt: "2026-12-04T16:00:00.000Z",
							pollIntervalSeconds: 21_600,
							consecutiveFailures: 0,
							listingCount: 20,
							inUse: 2,
							createdAt: "2026-12-01T10:00:00.000Z",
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
		// The all-boards list shows it without opening the source.
		const row = await screen.findByTestId("board-uk");
		expect(row.textContent).toContain("read fine");
		expect(row.textContent).toContain("every 6 hours");
		expect(row.textContent).toContain("2 people have saved or applied to them");
		expect(screen.getAllByRole("button", { name: "Read now" }).length).toBeGreaterThan(0);
		expect(screen.getAllByRole("button", { name: "Pause" }).length).toBeGreaterThan(0);
		expect(screen.getAllByRole("button", { name: "Stop and close" }).length).toBeGreaterThan(0);
		// Removing would delete people's saved listings, so it is off.
		for (const button of screen.getAllByRole("button", { name: "Remove" }))
			expect((button as HTMLButtonElement).disabled).toBe(true);
	});

	it("lists recent reads with their counts and says why one failed", async () => {
		api.admin.mockResolvedValueOnce({ fetchEnabled: true, history: [], sources: [source({})] });
		api.runs.mockResolvedValueOnce({
			runs: [
				{
					id: "r1",
					sourceId: "b1",
					board: "uk",
					boardLabel: "uk",
					registryId: "jobicy",
					startedAt: "2026-12-04T10:00:00.000Z",
					durationMs: 10_000,
					outcome: "error",
					reason: "timeout",
					httpStatus: null,
					bytes: null,
					entries: null,
					parsed: null,
					inserted: 0,
					updated: 0,
					closed: 0,
				},
			],
			lastDay: { total: 1, ok: 0, partial: 0, unchanged: 0, quarantined: 0, error: 1 },
		});
		view();
		expect((await screen.findByTestId("run-list")).textContent).toContain("Why: the source took too long");
		expect(screen.getByTestId("last-day").textContent).toContain("1 failed");
	});

	it("warns when an approved source's terms changed after the approval", async () => {
		api.admin.mockResolvedValueOnce({
			fetchEnabled: true,
			history: [],
			sources: [
				source({
					approval: {
						id: "a1",
						scope: "Show listings with credit",
						licenceReference: null,
						note: null,
						approvedByName: "Fixture Operator",
						approvedAt: "2026-12-04T10:00:00.000Z",
					},
					termsEdit: {
						editedByName: "Fixture Operator",
						editedAt: "2026-12-04T11:00:00.000Z",
						note: "Re-read the terms page",
						changedSinceApproval: true,
					},
				}),
			],
		});
		view();
		expect(await screen.findByText(/The terms changed after this source was approved/)).toBeTruthy();
	});
});
