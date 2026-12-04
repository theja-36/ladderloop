// @vitest-environment happy-dom
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { useEditorStore } from "../store";

const api = vi.hoisted(() => ({
	regions: ["DE"] as string[] | null,
	residence: null as string | null,
	openWrite: vi.fn(),
	toasts: [] as string[],
}));

vi.mock("@/features/resume/builder/draft", async () => {
	const { create } = await import("zustand/react");
	const { produce } = await import("immer");
	type State = {
		resume: { id: string; isLocked: boolean; data: unknown } | null;
		updateResumeData: (fn: (draft: never) => void) => void;
	};
	const useResumeStore = create<State>()((set) => ({
		resume: null,
		updateResumeData: (fn) =>
			set((state) => ({
				resume: state.resume ? { ...state.resume, data: produce(state.resume.data as object, fn as never) } : null,
			})),
	}));
	return { useResumeStore, useIsResumeLocked: () => useResumeStore((state) => state.resume?.isLocked ?? false) };
});
vi.mock("@/features/resume/builder/undo-toast", () => ({ undoToast: (message: string) => api.toasts.push(message) }));
vi.mock("@reactive-resume/ui/components/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/libs/orpc/client", () => ({
	orpc: {
		career: {
			profile: {
				queryOptions: () => ({
					queryKey: ["career", "profile"],
					queryFn: async () => ({ searchRegions: api.regions }),
				}),
			},
		},
	},
}));
vi.mock("@tanstack/react-router", () => ({
	useRouteContext: () => ({ session: { user: { residenceCountry: api.residence } } }),
	getRouteApi: () => ({ useSearch: () => ({}), useNavigate: () => vi.fn() }),
}));
vi.mock("../use-editor-mode", () => ({ useEditorMode: () => [undefined, api.openWrite] }));
vi.mock("@reactive-resume/ui/hooks/use-breakpoint", () => ({ useBreakpoint: () => "desktop" }));

import { useMarketStore } from "./market-store";
import { MarketTab } from "./market-tab";
import { useMarket } from "./use-market";
import { useResumeStore } from "@/features/resume/builder/draft";

function persona(): ResumeData {
	const data = structuredClone(defaultResumeData);
	data.picture = { ...data.picture, hidden: false, url: "/photos/synthetic.jpg" };
	data.basics.name = "Mira Quill";
	data.basics.phone = "";
	data.basics.customFields = [
		{ id: "cf-passport", icon: "", text: "Passport No: X0000000", link: "" },
		{ id: "cf-site", icon: "globe", text: "miraquill.example.test", link: "https://miraquill.example.test" },
	];
	data.metadata.page.format = "letter";
	return data;
}

function first<T>(list: readonly T[]): T {
	const [head] = list;
	if (head === undefined) throw new Error("Expected at least one element");
	return head;
}

const current = () => useResumeStore.getState().resume?.data as ResumeData;

function Harness() {
	const data = useResumeStore((state) => state.resume?.data as ResumeData);
	const market = useMarket(data);
	return <MarketTab market={market} data={data} />;
}

function mount(data: ResumeData = persona(), locked = false) {
	useResumeStore.setState({ resume: { id: "resume-a", isLocked: locked, data } as never });
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	return render(
		<QueryClientProvider client={client}>
			<I18nProvider i18n={i18n}>
				<Harness />
			</I18nProvider>
		</QueryClientProvider>,
	);
}

beforeEach(() => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	api.regions = ["DE"];
	api.residence = null;
	api.toasts = [];
	api.openWrite.mockReset();
	useMarketStore.setState({ resumeId: null, countries: null, accepted: [], rejected: [], answers: {}, preset: null });
	useEditorStore.setState({ fitRendered: { pageCount: 1, pageMap: undefined } });
});
afterEach(cleanup);

it("starts from the saved target countries and shows a loading state first", async () => {
	mount();
	expect(screen.getByText(/Loading the countries/)).toBeTruthy();
	expect(await screen.findByRole("button", { name: "Make this resume fit Germany" })).toBeTruthy();
	expect(screen.getByRole("button", { name: "Remove Germany" })).toBeTruthy();
});

it("asks for countries when none are chosen, without guessing from where the person lives", async () => {
	api.regions = null;
	api.residence = "FR";
	mount();
	expect(await screen.findByText(/Choose up to three countries/)).toBeTruthy();
	expect(screen.queryByRole("button", { name: /Make this resume fit/ })).toBeNull();
	expect(screen.getByText(/Where you live \(France\) is separate/)).toBeTruthy();
});

it("groups findings by severity and keeps the changes as Accept and Reject", async () => {
	mount();
	await screen.findByRole("button", { name: "Make this resume fit Germany" });
	expect(screen.getByRole("heading", { name: "Fix", level: 4 })).toBeTruthy();
	expect(screen.getAllByRole("button", { name: /^Accept: / }).length).toBeGreaterThan(0);
	expect(screen.getAllByRole("button", { name: /^Reject: / }).length).toBeGreaterThan(0);
});

it("accepts a change through the resume save path, lists it, and undoes it from the list", async () => {
	mount();
	await screen.findByRole("button", { name: "Make this resume fit Germany" });
	expect(current().metadata.page.format).toBe("letter");
	fireEvent.click(screen.getByRole("button", { name: /^Accept: .*A4/i }));
	await waitFor(() => expect(current().metadata.page.format).toBe("a4"));
	expect(api.toasts.length).toBe(1);

	const list = screen.getByRole("region", { name: "Changes you accepted" });
	fireEvent.click(within(list).getByRole("button", { name: /^Undo: / }));
	await waitFor(() => expect(current().metadata.page.format).toBe("letter"));
	expect(within(list).getByText("Undone")).toBeTruthy();
});

it("words a removal as taking it off, shows exactly what goes, and undoes it", async () => {
	mount();
	await screen.findByRole("button", { name: "Make this resume fit Germany" });
	const take = screen.getByRole("button", { name: "Take this off (you can undo)" });
	expect(screen.getByText("Passport No: X0000000")).toBeTruthy();
	expect(current().basics.customFields).toHaveLength(2);
	fireEvent.click(take);
	await waitFor(() => expect(current().basics.customFields.map((field) => field.id)).toEqual(["cf-site"]));
	fireEvent.click(
		within(screen.getByRole("region", { name: "Changes you accepted" })).getByRole("button", { name: /^Undo: / }),
	);
	await waitFor(() =>
		expect(current().basics.customFields.map((field) => field.id)).toEqual(["cf-passport", "cf-site"]),
	);
});

it("sets a change aside on Reject without touching the resume, and can show it again", async () => {
	mount();
	await screen.findByRole("button", { name: "Make this resume fit Germany" });
	const before = current();
	fireEvent.click(first(screen.getAllByRole("button", { name: /^Reject: / })));
	expect(current()).toBe(before);
	expect(screen.getByText(/You skipped/)).toBeTruthy();
	fireEvent.click(first(screen.getAllByRole("button", { name: "Show it again" })));
	expect(screen.queryByText(/You skipped/)).toBeNull();
});

it("fills a question only with what the person types", async () => {
	mount();
	await screen.findByRole("button", { name: "Make this resume fit Germany" });
	const input = screen.getByLabelText(/What phone number should employers use/) as HTMLInputElement;
	expect(input.value).toBe("");
	const add = within(input.closest("li") as HTMLElement).getByRole("button", { name: "Add" }) as HTMLButtonElement;
	expect(add.disabled).toBe(true);
	fireEvent.change(input, { target: { value: "+49 30 0000 0000" } });
	fireEvent.click(add);
	await waitFor(() => expect(current().basics.phone).toBe("+49 30 0000 0000"));
});

it("shows a preset's changes one by one and applies none until accepted", async () => {
	mount();
	fireEvent.click(await screen.findByRole("button", { name: "Make this resume fit Germany" }));
	const dialog = screen.getByRole("region", { name: "Make this resume fit Germany" });
	expect(within(dialog).getByText(/Change 1 of \d+/)).toBeTruthy();
	expect(current().metadata.page.format).toBe("letter");
	expect(within(dialog).queryAllByRole("button", { name: "Accept" })).toHaveLength(1);

	fireEvent.click(within(dialog).getByRole("button", { name: "Accept" }));
	await waitFor(() => expect(current().metadata.page.format).toBe("a4"));
	expect(within(dialog).getByText(/Change 2 of \d+/)).toBeTruthy();

	for (let guard = 0; guard < 20 && within(dialog).queryByRole("button", { name: "Skip" }); guard++)
		fireEvent.click(within(dialog).getByRole("button", { name: "Skip" }));
	expect(within(dialog).getByText(/Done: 1 accepted, \d+ skipped\./)).toBeTruthy();
	expect(within(dialog).getByText(/Already matching/)).toBeTruthy();
});

it("offers optional details that start empty, with leave-blank wording, and adds only typed words", async () => {
	mount();
	await screen.findByRole("button", { name: "Make this resume fit Germany" });
	const panel = screen.getByRole("region", { name: "Worth stating here" });
	expect(within(panel).getByText(/leave a question blank if you're unsure/)).toBeTruthy();
	const before = current().basics.customFields.length;
	const items = panel.querySelectorAll<HTMLElement>("[data-market-detail]");
	const authorization = [...items].find((item) => item.dataset.marketDetail?.endsWith(":work-authorization"));
	if (!authorization) throw new Error("Missing the work-authorization prompt");
	const input = within(authorization).getByRole("textbox") as HTMLInputElement;
	expect(input.value).toBe("");
	const add = within(authorization).getByRole("button", { name: "Add to contact line" }) as HTMLButtonElement;
	expect(add.disabled).toBe(true);
	expect(current().basics.customFields).toHaveLength(before);
	fireEvent.change(input, { target: { value: "Citizen of nowhere in particular" } });
	fireEvent.click(add);
	await waitFor(() => expect(current().basics.customFields.at(-1)?.text).toBe("Citizen of nowhere in particular"));
});

it("disables every change while the resume is locked", async () => {
	mount(persona(), true);
	await screen.findByRole("button", { name: "Make this resume fit Germany" });
	for (const button of screen.getAllByRole("button", { name: /^Accept: / }))
		expect((button as HTMLButtonElement).disabled).toBe(true);
});
