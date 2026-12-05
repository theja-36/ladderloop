import type { BansView } from "@reactive-resume/schema/operators";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { Input } from "@reactive-resume/ui/components/input";
import { Label } from "@reactive-resume/ui/components/label";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { SettingsSection } from "./section";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

type Found = {
	id: string;
	name: string;
	username: string;
	emailMasked: string;
	isOperator: boolean;
	banned: boolean;
};
type Banned = BansView["banned"][number];

/** "" bans until an operator lifts it. */
const DURATIONS = ["", "1", "7", "30", "90", "365"] as const;

const durationLabel = (value: (typeof DURATIONS)[number]) => {
	switch (value) {
		case "":
			return t`Until lifted`;
		case "1":
			return t`1 day`;
		default:
			return t`${value} days`;
	}
};

const when = (iso: string) => new Date(iso).toLocaleString();

function useRefresh() {
	const queryClient = useQueryClient();
	return () => queryClient.invalidateQueries({ queryKey: orpc.operators.bans.view.key() });
}

function BanAccount() {
	const refresh = useRefresh();
	const [query, setQuery] = useState("");
	const [found, setFound] = useState<Found | null | undefined>(undefined);
	const [reason, setReason] = useState("");
	const [days, setDays] = useState<(typeof DURATIONS)[number]>("");
	const find = useMutation({
		...orpc.operators.find.mutationOptions(),
		onSuccess: (result) => setFound(result),
		onError: (error) => toastError(error, t`Couldn't look up that account.`),
	});
	const ban = useMutation({
		...orpc.operators.bans.ban.mutationOptions(),
		onSuccess: async () => {
			setFound(undefined);
			setQuery("");
			setReason("");
			setDays("");
			await refresh();
		},
		onError: (error) => toastError(error, t`Couldn't ban this account.`),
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
					<Label htmlFor="ban-find">
						<Trans>Exact email address or username</Trans>
					</Label>
					<Input
						id="ban-find"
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
							<Trans>This account is an operator. Remove the operator role in Operators first.</Trans>
						</p>
					) : found.banned ? (
						<p className="text-sm/5 text-ink-3">
							<Trans>This account is already banned.</Trans>
						</p>
					) : (
						<form
							className="grid gap-2"
							onSubmit={(event) => {
								event.preventDefault();
								if (reason.trim().length < 10) return;
								const length = durationLabel(days).toLowerCase();
								if (
									window.confirm(
										t`Ban ${found.name} (${length})? They are signed out everywhere at once and can't sign in or use the API. Their public resumes are hidden, emails stop and scheduled jobs are cancelled.`,
									)
								)
									ban.mutate({
										userId: found.id,
										reason: reason.trim(),
										...(days ? { days: Number(days) } : {}),
									});
							}}
						>
							<div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_12rem]">
								<div className="grid gap-1">
									<Label htmlFor="ban-reason">
										<Trans>Why (seen by operators only)</Trans>
									</Label>
									<Input
										id="ban-reason"
										value={reason}
										placeholder={t`e.g. posted fake job adverts twice`}
										onChange={(event) => setReason(event.target.value)}
									/>
								</div>
								<div className="grid gap-1">
									<Label htmlFor="ban-length">
										<Trans>For how long</Trans>
									</Label>
									<NativeSelect
										id="ban-length"
										value={days}
										onChange={(event) => setDays(event.target.value as (typeof DURATIONS)[number])}
									>
										{DURATIONS.map((value) => (
											<option key={value} value={value}>
												{durationLabel(value)}
											</option>
										))}
									</NativeSelect>
								</div>
							</div>
							<Button
								type="submit"
								size="sm"
								variant="danger"
								className="w-fit"
								disabled={reason.trim().length < 10 || ban.isPending}
							>
								<Trans>Ban account</Trans>
							</Button>
						</form>
					)}
				</div>
			)}
		</div>
	);
}

function BannedRow({ account }: { account: Banned }) {
	const refresh = useRefresh();
	const lift = useMutation({
		...orpc.operators.bans.lift.mutationOptions(),
		onSuccess: () => refresh(),
		onError: (error) => toastError(error, t`Couldn't lift this ban.`),
	});
	return (
		<li className="grid gap-1.5 card p-3 text-sm/5 text-ink-2">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
					<span className="font-medium text-ink">{account.name}</span>
					<code className="text-[13px]">{account.username}</code>
					<span className="[overflow-wrap:anywhere] text-ink-3">{account.emailMasked}</span>
					{account.expiresAt ? (
						<Badge variant="warn">{t`Until ${when(account.expiresAt)}`}</Badge>
					) : (
						<Badge variant="danger">
							<Trans>Until lifted</Trans>
						</Badge>
					)}
				</span>
				<Button
					size="sm"
					variant="ghost"
					disabled={lift.isPending}
					onClick={() => {
						const reason = window.prompt(t`Lift ${account.name}'s ban? Why (at least 10 characters)?`);
						if (reason && reason.trim().length >= 10) lift.mutate({ userId: account.id, reason: reason.trim() });
					}}
				>
					<Trans>Lift ban</Trans>
				</Button>
			</div>
			<p className="text-[13px]/[18px] text-ink-3">
				{account.reason && account.bannedAt
					? t`Banned by ${account.bannedByName ?? "an operator"} on ${when(account.bannedAt)}: ${account.reason}`
					: t`Banned before bans were recorded here.`}
			</p>
		</li>
	);
}

/** Operators only: the server refuses everyone else, and the page says so. */
export function BansSettings() {
	const view = useQuery({ ...orpc.operators.bans.view.queryOptions({ input: {} }), retry: false });
	if (view.isPending) return <CareerLoading />;
	if (view.isError) {
		if ((view.error as { code?: string })?.code === "FORBIDDEN")
			return (
				<p className="card p-5 text-sm/6 text-ink-2">
					<Trans>Only an operator account can manage banned accounts.</Trans>
				</p>
			);
		return <CareerLoadError onRetry={() => void view.refetch()} />;
	}
	const { banned, history } = view.data;
	return (
		<div className="grid gap-8">
			<SettingsSection
				title={<Trans>Banned accounts</Trans>}
				description={
					<Trans>
						A banned account can't sign in or use the API, and its public resumes are hidden. Nothing it holds is
						deleted, so lifting the ban gives it all back, except scheduled jobs, which were cancelled.
					</Trans>
				}
			>
				{banned.length === 0 ? (
					<p className="card p-4 text-sm/5 text-ink-3">
						<Trans>No account is banned.</Trans>
					</p>
				) : (
					<ul className="grid gap-2" data-testid="banned-list">
						{banned.map((account) => (
							<BannedRow key={account.id} account={account} />
						))}
					</ul>
				)}
			</SettingsSection>

			<SettingsSection
				title={<Trans>Ban an account</Trans>}
				description={
					<Trans>
						Find the account by its exact email address or username. Operators can't be banned, and neither can your own
						account.
					</Trans>
				}
			>
				<BanAccount />
			</SettingsSection>

			{history.length > 0 && (
				<SettingsSection title={<Trans>Changes</Trans>}>
					<ul className="grid gap-2 card p-4 text-[13px]/[18px] text-ink-2" data-testid="ban-history">
						{history.map((entry) => (
							<li key={entry.id}>
								{entry.action === "lift"
									? t`${entry.changedByName} lifted ${entry.targetName}'s ban on ${when(entry.changedAt)}: ${entry.reason}`
									: entry.expiresAt
										? t`${entry.changedByName} banned ${entry.targetName} until ${when(entry.expiresAt)} on ${when(entry.changedAt)}: ${entry.reason}`
										: t`${entry.changedByName} banned ${entry.targetName} until lifted on ${when(entry.changedAt)}: ${entry.reason}`}
							</li>
						))}
					</ul>
				</SettingsSection>
			)}
		</div>
	);
}
