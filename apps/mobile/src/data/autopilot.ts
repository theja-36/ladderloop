import type { AutopilotItem } from "@reactive-resume/schema/autopilot";
import type { DismissReason } from "@reactive-resume/schema/listings";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAskingInput, isAwaitingReview } from "@reactive-resume/schema/autopilot";
import { useDataBackend } from "./provider";
import { client } from "@/api/client";

/**
 * Autopilot on the phone (D-077, D-082). It reads the same inbox as the web and lets the person accept or reject a
 * draft, answer a question, dismiss an item, pause, and ask for a run. It never approves or sends: approval is one
 * packet at a time on the application queue. Switching autopilot on or resuming it needs a signed-in web session, so
 * those calls are refused for the app's token and the screen says where to do it.
 *
 * Only a signed-in account has autopilot. The storyboard and guest modes show a short explanation instead.
 */
export function useAutopilotAvailable() {
	const { backend, scope } = useDataBackend();
	return backend.kind === "real" && scope !== null;
}

const key = (scope: string | null, ...rest: unknown[]) => [scope, "autopilot", ...rest];

export function useAutopilotCounts() {
	const { scope } = useDataBackend();
	const available = useAutopilotAvailable();
	return useQuery({
		queryKey: key(scope, "counts"),
		queryFn: () => client.autopilot.counts({}, { context: { scope: scope ?? undefined } }),
		enabled: available,
	});
}

export function useAutopilotInbox() {
	const { scope } = useDataBackend();
	const available = useAutopilotAvailable();
	return useQuery({
		queryKey: key(scope, "inbox"),
		queryFn: () => client.autopilot.inbox({ limit: 100 }, { context: { scope: scope ?? undefined } }),
		enabled: available,
	});
}

export function useAutopilotItem(id: string) {
	const { scope } = useDataBackend();
	const available = useAutopilotAvailable();
	return useQuery({
		queryKey: key(scope, "item", id),
		queryFn: () => client.autopilot.item({ id }, { context: { scope: scope ?? undefined } }),
		enabled: available && Boolean(id),
	});
}

export function useAutopilotSent() {
	const { scope } = useDataBackend();
	const available = useAutopilotAvailable();
	return useQuery({
		queryKey: key(scope, "sent"),
		queryFn: () => client.autopilot.sent({ limit: 50 }, { context: { scope: scope ?? undefined } }),
		enabled: available,
	});
}

export function useMailStatus() {
	const { scope } = useDataBackend();
	const available = useAutopilotAvailable();
	return useQuery({
		queryKey: key(scope, "mail"),
		queryFn: () => client.mail.status({}, { context: { scope: scope ?? undefined } }),
		enabled: available,
	});
}

/** The groups the inbox shows, with the same rule as the web and the server (`isAwaitingReview`, `isAskingInput`). */
export function autopilotGroups(items: readonly AutopilotItem[]) {
	return {
		ready: items.filter(isAwaitingReview),
		needsInput: items.filter(isAskingInput),
	};
}

export function useAutopilotActions() {
	const { scope } = useDataBackend();
	const queryClient = useQueryClient();
	const context = { context: { scope: scope ?? undefined } };
	const onSettled = () => queryClient.invalidateQueries({ queryKey: key(scope) });
	const pause = useMutation({ mutationFn: () => client.autopilot.pause({}, context), onSettled });
	const resume = useMutation({ mutationFn: () => client.autopilot.resume({}, context), onSettled });
	const runNow = useMutation({ mutationFn: () => client.autopilot.runNow({}, context), onSettled });
	const decide = useMutation({
		mutationFn: (input: { id: string; proposalId: string; decision: "accept" | "reject" }) =>
			client.autopilot.decideProposal(input, context),
		onSettled,
	});
	const answer = useMutation({
		mutationFn: (input: { id: string; questionId: string; answer: string }) => client.autopilot.answer(input, context),
		onSettled,
	});
	const dismiss = useMutation({
		mutationFn: (input: { id: string; reason: DismissReason; exclude?: "employer" | "kind" }) =>
			client.autopilot.dismiss(input, context),
		onSettled,
	});
	return { pause, resume, runNow, decide, answer, dismiss };
}

/** True when the server refused because the call did not come from a signed-in web session (D-082). */
export const needsWebSession = (error: unknown) =>
	typeof error === "object" && error !== null && "code" in error && (error as { code?: unknown }).code === "FORBIDDEN";
