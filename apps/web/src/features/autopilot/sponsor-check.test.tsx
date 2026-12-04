import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { EmployerRegisterCheck, SponsorRegisterStatus } from "./sponsor-check";

const api = vi.hoisted(() => ({ lookup: vi.fn(), registers: vi.fn() }));
vi.mock("@/libs/orpc/client", () => ({
	orpc: {
		sponsors: {
			lookup: { mutationOptions: () => ({ mutationFn: api.lookup }) },
			registers: { queryOptions: () => ({ queryKey: ["registers"], queryFn: api.registers, retry: false }) },
		},
	},
}));
vi.mock("@/libs/error-message", () => ({ toastError: vi.fn() }));

beforeAll(() => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
});

const wrap = (node: React.ReactNode) =>
	render(
		<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
			<I18nProvider i18n={i18n}>{node}</I18nProvider>
		</QueryClientProvider>,
	);

const base = {
	country: "GB",
	registerAvailable: true,
	registerName: "UK register of licensed sponsors",
	registerDate: "2026-11-01",
	sourceUrl: "https://example.com/register",
	rule: null,
	listed: false,
	entries: [],
	statement: "Not found on the register we hold. That is not a refusal.",
};

beforeEach(() => {
	api.lookup.mockReset();
	api.registers.mockReset();
});

describe("employer register check", () => {
	it("says no register is loaded rather than 'not found' when none is imported", async () => {
		api.lookup.mockResolvedValue({
			...base,
			registerAvailable: false,
			registerName: null,
			registerDate: null,
			sourceUrl: null,
		});
		wrap(<EmployerRegisterCheck company="Acme Ltd" />);
		fireEvent.click(screen.getByRole("button", { name: /check employer/i }));
		expect((await screen.findByTestId("sponsor-result")).textContent).toContain("No register loaded yet");
		expect(screen.queryByText("Not found")).toBeNull();
	});

	it("shows a compact-spelling match as something to check, never as listed", async () => {
		api.lookup.mockResolvedValue({
			...base,
			rule: "compact",
			statement: "A similarly spelled name appears. Check it yourself.",
		});
		wrap(<EmployerRegisterCheck company="Acme Ltd" />);
		fireEvent.click(screen.getByRole("button", { name: /check employer/i }));
		const result = await screen.findByTestId("sponsor-result");
		expect(result.textContent).toContain("Possible match: check");
		expect(result.textContent).not.toContain("Listed on the register");
	});

	it("shows an exact match as listed with the API's own sentence", async () => {
		api.lookup.mockResolvedValue({
			...base,
			rule: "exact",
			listed: true,
			entries: [{ organisation: "Acme Ltd", town: "Leeds", county: null, route: "Skilled Worker", rating: "A" }],
			statement: "Listed on the register. Not a promise to sponsor this role.",
		});
		wrap(<EmployerRegisterCheck company="Acme Ltd" country="GB" sentence="Employer is on the register." />);
		expect(screen.getByText("Employer is on the register.")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: /check employer/i }));
		const result = await screen.findByTestId("sponsor-result");
		expect(result.textContent).toContain("Listed on the register");
		expect(result.textContent).toContain("Not a promise to sponsor this role.");
		expect(api.lookup).toHaveBeenCalledWith({ company: "Acme Ltd", country: "GB" }, expect.anything());
	});
});

describe("sponsor register status", () => {
	it("has an honest empty state", async () => {
		api.registers.mockResolvedValue([]);
		wrap(<SponsorRegisterStatus />);
		expect(await screen.findByText(/No register loaded yet/)).toBeTruthy();
	});

	it("shows the register date and how many lines it holds", async () => {
		api.registers.mockResolvedValue([
			{
				country: "GB",
				registerName: "UK register of licensed sponsors",
				registerDate: "2026-11-01",
				sourceUrl: "https://example.com",
				organisations: 3,
				lines: 5,
				importedAt: "2026-12-01T00:00:00.000Z",
			},
		]);
		wrap(<SponsorRegisterStatus />);
		const text = (await screen.findByText(/Register dated 2026-11-01/)).textContent ?? "";
		expect(text).toContain("3 employers");
		expect(text).toContain("5 lines");
	});
});
