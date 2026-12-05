import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vite-plus/test";
// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuditSettings } from "./audit";

type Input = { category?: string; cursor?: string };
const api = vi.hoisted(() => ({ audit: vi.fn() }));
vi.mock("@/libs/orpc/client", () => ({
	orpc: {
		operators: {
			audit: {
				infiniteOptions: (options: {
					input: (cursor: string | undefined) => Input;
					initialPageParam: string | undefined;
					getNextPageParam: (page: { nextCursor: string | null }) => string | undefined;
				}) => ({
					queryKey: ["audit", options.input(options.initialPageParam)],
					queryFn: ({ pageParam }: { pageParam: string | undefined }) => api.audit(options.input(pageParam)),
					initialPageParam: options.initialPageParam,
					getNextPageParam: options.getNextPageParam,
				}),
			},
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
				<AuditSettings />
			</I18nProvider>
		</QueryClientProvider>,
	);

const entry = (id: string, overrides: Record<string, unknown> = {}) => ({
	id,
	kind: "operator.grant",
	at: "2026-12-05T09:00:00.000Z",
	actorName: "Ops Person",
	subject: "Alice Fixture",
	detail: "Runs the UK job sources",
	count: null,
	until: null,
	...overrides,
});

describe("audit log settings", () => {
	it("tells a non-operator that only an operator can read the audit log", async () => {
		api.audit.mockRejectedValueOnce(Object.assign(new Error("Forbidden"), { code: "FORBIDDEN" }));
		view();
		expect(await screen.findByText("Only an operator account can read the audit log.")).toBeTruthy();
	});

	it("says what each operator did in a sentence, with their own words after it", async () => {
		api.audit.mockResolvedValueOnce({
			entries: [
				entry("a"),
				entry("b", { kind: "account.ban", subject: "Mallory Fixture", detail: "Fake adverts", until: null }),
				entry("c", { kind: "board.retire", subject: "Jobicy UK (jobicy)", detail: null, count: 12 }),
				entry("d", { kind: "source.revoke", actorName: null, subject: "Jobicy", detail: null }),
				entry("e", { kind: "register.import", subject: "Workers register (GB)", detail: "register.csv", count: 9 }),
			],
			nextCursor: null,
		});
		view();
		const list = await screen.findByTestId("audit-entries");
		expect(list.textContent).toContain("Ops Person made Alice Fixture an operator");
		expect(list.textContent).toContain("Runs the UK job sources");
		expect(list.textContent).toContain("Ops Person banned Mallory Fixture until lifted");
		expect(list.textContent).toContain("stopped the board Jobicy UK (jobicy) and closed 12 listings");
		expect(list.textContent).toContain("An operator revoked the approval of Jobicy");
		expect(list.textContent).toContain("imported 9 lines into Workers register (GB)");
		expect(list.textContent).toContain("File: register.csv");
		expect(screen.queryByRole("button", { name: "Show older" })).toBeNull();
	});

	it("shows older entries with the cursor it was given, and filters by area", async () => {
		api.audit.mockImplementation(async (input: Input) => {
			if (input.category === "bans") return { entries: [entry("ban", { kind: "account.lift" })], nextCursor: null };
			if (input.cursor === "123~role:a")
				return { entries: [entry("old", { subject: "Older Fixture" })], nextCursor: null };
			return { entries: [entry("a")], nextCursor: "123~role:a" };
		});
		view();
		fireEvent.click(await screen.findByRole("button", { name: "Show older" }));
		await waitFor(() => expect(screen.getByTestId("audit-entries").textContent).toContain("Older Fixture"));
		expect(screen.queryByRole("button", { name: "Show older" })).toBeNull();
		fireEvent.change(screen.getByLabelText("Show"), { target: { value: "bans" } });
		await waitFor(() =>
			expect(screen.getByTestId("audit-entries").textContent).toContain("lifted Alice Fixture's ban"),
		);
		expect(api.audit).toHaveBeenCalledWith({ category: "bans" });
	});
});
