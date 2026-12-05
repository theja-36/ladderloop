import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vite-plus/test";
// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RegistersSettings } from "./registers";

const api = vi.hoisted(() => ({
	view: vi.fn(),
	mutation: () => ({ mutationFn: async () => ({}) }),
}));
vi.mock("@/libs/orpc/client", () => ({
	orpc: {
		sponsors: {
			admin: {
				view: {
					queryOptions: () => ({ queryKey: ["register-admin"], queryFn: api.view, retry: false }),
					key: () => ["register-admin"],
				},
				import: { mutationOptions: api.mutation },
				remove: { mutationOptions: api.mutation },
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
				<RegistersSettings />
			</I18nProvider>
		</QueryClientProvider>,
	);

describe("sponsor registers settings", () => {
	it("tells a non-operator that only an operator can manage registers", async () => {
		api.view.mockRejectedValueOnce(Object.assign(new Error("Forbidden"), { code: "FORBIDDEN" }));
		view();
		expect(await screen.findByText("Only an operator account can manage sponsor registers.")).toBeTruthy();
	});

	it("shows what each register holds, how to get the file, and the import history", async () => {
		api.view.mockResolvedValueOnce({
			maxUploadBytes: 60 * 1024 * 1024,
			registers: [
				{
					market: "GB",
					registerName: "UK Register of Licensed Sponsors: Workers",
					sourceUrl: "https://www.gov.uk/government/publications/register-of-licensed-sponsors-workers",
					howTo: "Download the Workers register as CSV from the gov.uk page and upload it.",
					held: {
						lines: 120,
						organisations: 100,
						registerDate: "2026-12-01",
						importedAt: "2026-12-04T10:00:00.000Z",
						sourceUrl: "https://www.gov.uk/government/publications/register-of-licensed-sponsors-workers",
					},
				},
				{
					market: "IE",
					registerName: "Employment permits issued to companies",
					sourceUrl: "https://enterprise.gov.ie/",
					howTo: "Upload the .xlsx as downloaded.",
					held: null,
				},
			],
			imports: [
				{
					id: "i1",
					market: "GB",
					registerName: "UK Register of Licensed Sponsors: Workers",
					fileName: "register.csv",
					registerDate: "2026-12-01",
					rowsRead: 121,
					imported: 120,
					rejected: 1,
					skipped: 0,
					duplicates: 0,
					replaced: 0,
					importedByName: "Fixture Operator",
					importedAt: "2026-12-04T10:00:00.000Z",
				},
			],
		});
		view();
		const uk = await screen.findByTestId("register-GB");
		expect(uk.textContent).toContain("100 employers on 120 lines");
		expect(uk.textContent).toContain("register dated 2026-12-01");
		expect(screen.getByTestId("register-IE").textContent).toContain("Not imported");
		expect(screen.getByTestId("register-imports").textContent).toContain(
			"120 lines from register.csv by Fixture Operator",
		);
		// Nothing to check until a file is chosen.
		for (const button of screen.getAllByRole("button", { name: "Check file" }))
			expect((button as HTMLButtonElement).disabled).toBe(true);
	});
});
