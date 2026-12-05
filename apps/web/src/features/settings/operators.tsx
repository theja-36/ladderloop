import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { Input } from "@reactive-resume/ui/components/input";
import { Label } from "@reactive-resume/ui/components/label";
import { SettingsSection } from "./section";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

type Found = {
	id: string;
	name: string;
	username: string;
	emailMasked: string;
	emailVerified: boolean;
	isOperator: boolean;
	banned: boolean;
};

function useRefresh() {
	const queryClient = useQueryClient();
	return () => queryClient.invalidateQueries({ queryKey: orpc.operators.view.key() });
}

function AddOperator() {
	const refresh = useRefresh();
	const [query, setQuery] = useState("");
	const [found, setFound] = useState<Found | null | undefined>(undefined);
	const [reason, setReason] = useState("");
	const find = useMutation({
		...orpc.operators.find.mutationOptions(),
		onSuccess: (result) => setFound(result),
		onError: (error) => toastError(error, t`Couldn't look up that account.`),
	});
	const grant = useMutation({
		...orpc.operators.grant.mutationOptions(),
		onSuccess: async () => {
			setFound(undefined);
			setQuery("");
			setReason("");
			await refresh();
		},
		onError: (error) => toastError(error, t`Couldn't make this account an operator.`),
	});
	return (
		<div className="grid gap-3 card p-4">
			<form
				className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
				onSubmit={(event) => {
					event.preventDefault();
					if (query.trim().length >= 2) find.mutate({ query: query.trim() });
				}}
			>
				<div className="grid gap-1">
					<Label htmlFor="operator-find">
						<Trans>Exact email address or username</Trans>
					</Label>
					<Input
						id="operator-find"
						value={query}
						autoComplete="off"
						onChange={(event) => {
							setQuery(event.target.value);
							setFound(undefined);
						}}
					/>
				</div>
				<Button type="submit" variant="secondary" size="sm" disabled={query.trim().length < 2 || find.isPending}>
					<Trans>Find</Trans>
				</Button>
			</form>
			{found === null && (
				<p className="text-sm/5 text-ink-3" role="status">
					<Trans>No account has exactly that email address or username.</Trans>
				</p>
			)}
			{found && (
				<div className="grid gap-2 border-t border-line pt-3" data-testid="found-account">
					<p className="text-sm/5 text-ink">
						{found.name} · <code className="text-[13px]">{found.username}</code> · {found.emailMasked}
					</p>
					{found.isOperator ? (
						<p className="text-sm/5 text-ink-3">
							<Trans>This account is already an operator.</Trans>
						</p>
					) : found.banned ? (
						<p className="text-sm/5 text-ink-3">
							<Trans>This account is banned, so it can't be an operator. Lift the ban in Banned accounts first.</Trans>
						</p>
					) : !found.emailVerified ? (
						<p className="text-sm/5 text-warn-text">
							<Trans>This account hasn't verified its email address, so it can't be an operator yet.</Trans>
						</p>
					) : (
						<form
							className="grid gap-2"
							onSubmit={(event) => {
								event.preventDefault();
								if (reason.trim().length < 10) return;
								if (
									window.confirm(
										t`Make ${found.name} an operator? They will be able to approve job sources, manage boards, import sponsor registers and change operators.`,
									)
								)
									grant.mutate({ userId: found.id, reason: reason.trim() });
							}}
						>
							<div className="grid gap-1">
								<Label htmlFor="operator-reason">
									<Trans>Why (kept with the change)</Trans>
								</Label>
								<Input
									id="operator-reason"
									value={reason}
									placeholder={t`e.g. runs the UK job sources from January`}
									onChange={(event) => setReason(event.target.value)}
								/>
							</div>
							<Button type="submit" size="sm" className="w-fit" disabled={reason.trim().length < 10 || grant.isPending}>
								<Trans>Make operator</Trans>
							</Button>
						</form>
					)}
				</div>
			)}
		</div>
	);
}

function RemoveOperator({ id, name, you, last }: { id: string; name: string; you: boolean; last: boolean }) {
	const refresh = useRefresh();
	const queryClient = useQueryClient();
	const revoke = useMutation({
		...orpc.operators.revoke.mutationOptions(),
		onSuccess: async () => {
			// Removing yourself ends your access to these screens; refetching shows that straight away.
			await (you ? queryClient.invalidateQueries() : refresh());
		},
		onError: (error) => toastError(error, t`Couldn't remove this operator.`),
	});
	return (
		<Button
			size="sm"
			variant="ghost"
			disabled={last || revoke.isPending}
			title={last ? t`The last operator can't be removed. Add another operator first.` : undefined}
			onClick={() => {
				const reason = window.prompt(
					you
						? t`Remove your own operator role? You will lose access to these screens. Why (at least 10 characters)?`
						: t`Remove ${name}'s operator role? Why (at least 10 characters)?`,
				);
				if (reason && reason.trim().length >= 10) revoke.mutate({ userId: id, reason: reason.trim() });
			}}
		>
			<Trans>Remove</Trans>
		</Button>
	);
}

/** Operators only: the server refuses everyone else, and the page says so. */
export function OperatorsSettings() {
	const view = useQuery({ ...orpc.operators.view.queryOptions({ input: {} }), retry: false });
	if (view.isPending) return <CareerLoading />;
	if (view.isError) {
		if ((view.error as { code?: string })?.code === "FORBIDDEN")
			return (
				<p className="card p-5 text-sm/6 text-ink-2">
					<Trans>Only an operator account can manage operators.</Trans>
				</p>
			);
		return <CareerLoadError onRetry={() => void view.refetch()} />;
	}
	const { operators, history } = view.data;
	return (
		<div className="grid gap-8">
			<SettingsSection
				title={<Trans>Operators</Trans>}
				description={
					<Trans>
						Operators approve job sources, manage boards, import sponsor registers and change who is an operator. Give
						the role only to people who run the service, and ask them to turn on two-step sign-in.
					</Trans>
				}
			>
				<ul className="grid gap-2" data-testid="operator-list">
					{operators.map((operator) => (
						<li
							key={operator.id}
							className="flex flex-wrap items-center justify-between gap-2 card p-3 text-sm/5 text-ink-2"
						>
							<span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
								<span className="font-medium text-ink">{operator.name}</span>
								<code className="text-[13px]">{operator.username}</code>
								<span className="[overflow-wrap:anywhere] text-ink-3">{operator.email}</span>
								{operator.you && (
									<Badge variant="info">
										<Trans>You</Trans>
									</Badge>
								)}
								{!operator.twoFactorEnabled && (
									<Badge variant="warn">
										<Trans>No two-step sign-in</Trans>
									</Badge>
								)}
							</span>
							<RemoveOperator id={operator.id} name={operator.name} you={operator.you} last={operators.length <= 1} />
						</li>
					))}
				</ul>
			</SettingsSection>

			<SettingsSection
				title={<Trans>Add an operator</Trans>}
				description={
					<Trans>Find the account by its exact email address or username. It needs a verified email address.</Trans>
				}
			>
				<AddOperator />
			</SettingsSection>

			{history.length > 0 && (
				<SettingsSection title={<Trans>Changes</Trans>}>
					<ul className="grid gap-2 card p-4 text-[13px]/[18px] text-ink-2" data-testid="operator-history">
						{history.map((entry) => (
							<li key={entry.id}>
								{entry.action === "grant"
									? t`${entry.changedByName} made ${entry.targetName} an operator on ${new Date(entry.changedAt).toLocaleString()}: ${entry.reason}`
									: t`${entry.changedByName} removed ${entry.targetName} as an operator on ${new Date(entry.changedAt).toLocaleString()}: ${entry.reason}`}
							</li>
						))}
					</ul>
				</SettingsSection>
			)}
		</div>
	);
}
