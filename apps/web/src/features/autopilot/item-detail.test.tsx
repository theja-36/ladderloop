import type { AutopilotItem } from "@reactive-resume/schema/autopilot";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ItemDetail } from "./item-detail";

const api = vi.hoisted(() => ({ decide: vi.fn(), dismiss: vi.fn(), answer: vi.fn() }));
vi.mock("@/libs/orpc/client", () => {
	const key = () => ["autopilot"];
	return {
		orpc: {
			autopilot: {
				key,
				decideProposal: { mutationOptions: () => ({ mutationFn: api.decide }) },
				dismiss: { mutationOptions: () => ({ mutationFn: api.dismiss }) },
				answer: { mutationOptions: () => ({ mutationFn: api.answer }) },
			},
			discover: { get: { queryOptions: () => ({ queryKey: ["listing"], queryFn: () => new Promise(() => {}) }) } },
			resume: {
				list: {
					queryOptions: () => ({ queryKey: ["resumes"], queryFn: async () => [{ id: "r1", name: "My resume" }] }),
				},
			},
			sponsors: { lookup: { mutationOptions: () => ({ mutationFn: vi.fn() }) } },
		},
	};
});
vi.mock("@/libs/error-message", () => ({ toastError: vi.fn() }));
vi.mock("@/features/career/shared", () => ({ useNow: () => new Date("2026-12-04T12:00:00Z") }));
vi.mock("@tanstack/react-router", () => ({
	Link: ({ children, to, className }: { children: React.ReactNode; to: string; className?: string }) => (
		<a href={to} className={className}>
			{children}
		</a>
	),
}));

beforeAll(() => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
});

const item: AutopilotItem = {
	id: "i1",
	state: "needs-input",
	queueState: "needs-review",
	queueItemId: "q1",
	applicationId: "app1",
	listing: {
		id: "l1",
		title: "Data Analyst",
		company: "Acme Ltd",
		place: "Leeds",
		listingUrl: "https://example.com/job",
	},
	why: {
		sentence: "Prepared because it matches your search for analyst roles.",
		searchNames: ["Analyst"],
		strength: "good",
		reasons: [],
		gaps: [],
		unknowns: [],
		sponsorRegister: "Acme Ltd appears on the register we hold.",
	},
	proposals: [
		{
			id: "p1",
			kind: "cover-letter",
			status: "pending",
			title: "Cover letter",
			body: "I want to work at Acme because [your reason].",
			html: null,
			factIds: [],
			origin: "local",
			resumeId: null,
			threadId: null,
		},
	],
	questions: [
		{ id: "q-reason", kind: "letter-reason", text: "Why Acme?", answered: false, blocking: true },
		{
			id: "q-profile",
			kind: "application-profile",
			text: "Save your application profile.",
			answered: false,
			blocking: false,
		},
	],
	engine: "local",
	note: "No AI provider is set up, so the drafts were written without a model.",
	never: ["Visa questions", "Sending the application: you do that on the employer's own page"],
	dismissReason: null,
	preparedAt: "2026-12-04T10:00:00.000Z",
	scores: null,
	sent: null,
	notSentBecause: null,
};

const view = (value: AutopilotItem = item) =>
	render(
		<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
			<I18nProvider i18n={i18n}>
				<ItemDetail item={value} />
			</I18nProvider>
		</QueryClientProvider>,
	);

beforeEach(() => {
	api.decide.mockReset().mockResolvedValue(item);
	api.dismiss.mockReset().mockResolvedValue({ id: "i1" });
	api.answer.mockReset().mockResolvedValue(item);
});

describe("autopilot item detail", () => {
	it("says LadderLoop prepares and the person sends, and offers no approve-all or send", () => {
		view();
		expect(screen.getByText(/LadderLoop prepares, you send\./)).toBeTruthy();
		expect(screen.queryByRole("button", { name: /approve all|send all|submit|apply for me/i })).toBeNull();
		expect(screen.queryByRole("link", { name: /approve all|send all/i })).toBeNull();
		// Approval stays on the queue, one packet at a time.
		const queue = screen.getByRole("link", { name: /review and approve on the queue/i });
		expect(queue.getAttribute("href")).toBe("/dashboard/applications/queue");
	});

	it("will not accept a letter that still has a blank, and says why", () => {
		view();
		const accept = screen.getByRole("button", { name: /accept this draft/i });
		expect(accept.hasAttribute("disabled") || accept.getAttribute("aria-disabled") === "true").toBe(true);
		expect(screen.getByText(/still has a \[blank\]/)).toBeTruthy();
	});

	it("accepts or rejects one draft at a time", async () => {
		const [letter] = item.proposals;
		if (!letter) throw new Error("fixture has no letter");
		view({ ...item, proposals: [{ ...letter, body: "I want to work at Acme." }] });
		fireEvent.click(screen.getByRole("button", { name: /reject/i }));
		await vi.waitFor(() => expect(api.decide).toHaveBeenCalled());
		expect(api.decide.mock.calls[0]?.[0]).toEqual({ id: "i1", proposalId: "p1", decision: "reject" });
	});

	it("saves an answer to the question it was asked", async () => {
		view();
		fireEvent.change(screen.getByLabelText("Why Acme?"), { target: { value: "I like their data work." } });
		fireEvent.click(screen.getByRole("button", { name: /save answer/i }));
		await vi.waitFor(() => expect(api.answer).toHaveBeenCalled());
		expect(api.answer.mock.calls[0]?.[0]).toEqual({
			id: "i1",
			questionId: "q-reason",
			answer: "I like their data work.",
		});
	});

	it("sends questions settled elsewhere to their screen instead of an answer box", () => {
		view();
		expect(screen.getByRole("link", { name: /open your application profile/i }).getAttribute("href")).toBe(
			"/dashboard/settings/profile",
		);
	});

	it("dismisses with a reason and can stop preparing for the employer", async () => {
		view();
		const [notForMe] = screen.getAllByRole("button", { name: /not for me/i });
		if (!notForMe) throw new Error("no Not for me button");
		fireEvent.click(notForMe);
		fireEvent.change(await screen.findByLabelText("Next time"), { target: { value: "employer" } });
		fireEvent.click(screen.getByRole("button", { name: /move to trash/i }));
		await vi.waitFor(() => expect(api.dismiss).toHaveBeenCalled());
		expect(api.dismiss.mock.calls[0]?.[0]).toEqual({ id: "i1", reason: "not-my-field", exclude: "employer" });
	});

	it("lists what autopilot never does and shows the sponsor note", () => {
		view();
		expect(screen.getByText("Visa questions")).toBeTruthy();
		expect(screen.getByText("Acme Ltd appears on the register we hold.")).toBeTruthy();
		expect(screen.getByRole("button", { name: /check employer/i })).toBeTruthy();
	});
});
