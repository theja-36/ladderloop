// @vitest-environment happy-dom

import type { ReviewDetail } from "@reactive-resume/schema/teams";
import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ConfirmDialogProvider } from "@/hooks/use-confirm";

const api = vi.hoisted(() => ({ get: vi.fn(), comment: vi.fn(), withdraw: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
	Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
}));
vi.mock("@/libs/orpc/client", () => {
	const mutation = (mutationFn: (input: unknown) => unknown) => ({ mutationOptions: () => ({ mutationFn }) });
	return {
		orpc: {
			teams: {
				key: () => ["teams"],
				reviews: {
					get: { queryOptions: () => ({ queryKey: ["review"], queryFn: api.get }) },
					comment: mutation(api.comment),
					withdraw: mutation(api.withdraw),
					assign: mutation(vi.fn()),
					submit: mutation(vi.fn()),
					decide: mutation(vi.fn()),
					close: mutation(vi.fn()),
				},
			},
		},
	};
});

i18n.loadAndActivate({ locale: "en", messages: {} });
const { ReviewPage } = await import("./review-page");

const none = { comment: false, submit: false, decide: false, assign: false, close: false, withdraw: false };
const review = (over: Partial<ReviewDetail>): ReviewDetail => ({
	id: "v1",
	title: "Fictional resume",
	kind: "resume",
	state: "assigned",
	requester: "Sam Example",
	reviewer: "Ro Example",
	mine: false,
	assignedToMe: false,
	dueOn: "2026-12-04",
	overdue: false,
	createdAt: new Date("2026-11-27T10:00:00Z"),
	teamId: "t1",
	teamName: "Fictional club",
	question: "Is the summary clear?",
	requireApproval: false,
	lines: [{ key: "summary", heading: "Summary", text: "I build fictional things." }],
	comments: [],
	can: none,
	reviewers: [],
	...over,
});

function renderPage() {
	render(
		<I18nProvider i18n={i18n}>
			<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
				<ConfirmDialogProvider>
					<ReviewPage reviewId="v1" />
				</ConfirmDialogProvider>
			</QueryClientProvider>
		</I18nProvider>,
	);
}

afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});

it("shows no document and no actions to someone who may not read it", async () => {
	api.get.mockResolvedValue(review({ lines: null, question: "", title: "" }));
	renderPage();
	expect(await screen.findByText(/You can't read the document at this step/)).toBeTruthy();
	expect(screen.queryByText("I build fictional things.")).toBeNull();
	expect(screen.queryByRole("button")).toBeNull();
});

it("lets the reviewer comment on one line and offers only what the server allows", async () => {
	api.get.mockResolvedValue(review({ assignedToMe: true, can: { ...none, comment: true, submit: true } }));
	renderPage();
	fireEvent.click(await screen.findByRole("button", { name: "Comment on Summary" }));
	fireEvent.change(screen.getByRole("textbox", { name: "Comment on Summary" }), { target: { value: "Say what." } });
	fireEvent.click(screen.getAllByRole("button", { name: "Add comment" })[0] as HTMLElement);
	await waitFor(() =>
		expect(api.comment.mock.calls[0]?.[0]).toEqual({ reviewId: "v1", lineKey: "summary", body: "Say what." }),
	);
	expect(screen.getByRole("button", { name: "Send review" })).toBeTruthy();
	expect(screen.queryByRole("button", { name: "Withdraw" })).toBeNull();
});

it("deletes a review only after the requester confirms", async () => {
	api.get.mockResolvedValue(review({ mine: true, can: { ...none, withdraw: true } }));
	renderPage();
	fireEvent.click(await screen.findByRole("button", { name: "Withdraw" }));
	expect(api.withdraw).not.toHaveBeenCalled();
	const dialog = await screen.findByRole("alertdialog");
	expect(dialog.textContent).toContain("can't be undone");
	fireEvent.click(screen.getAllByRole("button", { name: "Withdraw" }).at(-1) as HTMLElement);
	await waitFor(() => expect(api.withdraw.mock.calls[0]?.[0]).toEqual({ reviewId: "v1" }));
});
