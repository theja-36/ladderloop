// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DEFAULT_ASSISTANT_POLICY } from "@reactive-resume/schema/assistant-access";
import { ConfirmDialogProvider } from "@/hooks/use-confirm";

const api = vi.hoisted(() => ({ get: vi.fn(), save: vi.fn(), clearActivity: vi.fn() }));
vi.mock("@/libs/orpc/client", () => ({
	client: { assistantAccess: api },
	orpc: {
		assistantAccess: { get: { queryOptions: () => ({ queryKey: ["assistant-access"], queryFn: api.get }) } },
	},
}));

i18n.loadAndActivate({ locale: "en", messages: {} });
const { AssistantAccessSection } = await import("./assistant-access");

const call = (id: string, name: string, outcome: "ok" | "refused") => ({
	id,
	name,
	category: "external",
	outcome,
	method: "apiKey",
	createdAt: new Date("2026-11-27T10:00:00Z"),
});

function renderSection() {
	render(
		<I18nProvider i18n={i18n}>
			<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
				<ConfirmDialogProvider>
					<AssistantAccessSection />
				</ConfirmDialogProvider>
			</QueryClientProvider>
		</I18nProvider>,
	);
}

afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});

it("shows the limits and saves one change without dropping the others", async () => {
	api.get.mockResolvedValue({ policy: DEFAULT_ASSISTANT_POLICY, activity: [] });
	renderSection();
	const destructive = await screen.findByRole("switch", { name: /Change or delete existing records/ });
	expect(destructive.getAttribute("aria-checked")).toBe("false");
	expect(screen.getByText("No assistant has called anything.")).toBeTruthy();
	fireEvent.click(destructive);
	await waitFor(() => expect(api.save).toHaveBeenCalledWith({ ...DEFAULT_ASSISTANT_POLICY, destructive: true }));
});

it("approves a refused tool only after confirmation, and never offers it for hidden-contact files", async () => {
	api.get.mockResolvedValue({
		policy: DEFAULT_ASSISTANT_POLICY,
		activity: [call("1", "apply_resume_patch", "refused"), call("2", "download_resume_pdf", "refused")],
	});
	renderSection();
	fireEvent.click(await screen.findByRole("button", { name: "Allow apply_resume_patch" }));
	expect(screen.queryByRole("button", { name: "Allow download_resume_pdf" })).toBeNull();
	expect(api.save).not.toHaveBeenCalled();
	fireEvent.click(await screen.findByRole("button", { name: "Allow" }));
	await waitFor(() =>
		expect(api.save).toHaveBeenCalledWith({ ...DEFAULT_ASSISTANT_POLICY, allowedTools: ["apply_resume_patch"] }),
	);
});
