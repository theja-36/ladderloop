import type { RouterOutput } from "@/libs/orpc/client";
import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { Input } from "@reactive-resume/ui/components/input";
import { SwitchRow } from "@reactive-resume/ui/components/switch";
import { SettingsRow, SettingsSection, TextAction } from "../section";
import { toastError } from "@/libs/error-message";
import { client, orpc } from "@/libs/orpc/client";

type Routing = RouterOutput["ai"]["routing"]["get"];

/** Where AI work goes, whether a local model is available, and how much this month is estimated to have cost. */
export function AiRoutingSection() {
	const { t } = useLingui();
	const queryClient = useQueryClient();
	const query = useQuery(orpc.ai.routing.get.queryOptions({ input: {} }));
	const recheck = useMutation({
		mutationFn: () => client.ai.routing.get({ recheck: true }),
		onSuccess: (data) => queryClient.setQueryData(orpc.ai.routing.get.queryKey({ input: {} }), data),
		onError: (error) => toastError(error, t`Couldn't check the model. Try again.`),
	});
	const save = useMutation({
		...orpc.ai.routing.set.mutationOptions(),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.ai.routing.key() }),
		onError: (error) => toastError(error, t`Couldn't change this. Try again.`),
	});
	if (query.isError)
		return (
			<SettingsSection title={<Trans>Where AI runs</Trans>}>
				<p role="alert" className="text-sm text-danger-text">
					<Trans>This couldn't be loaded, so nothing here is confirmed.</Trans>{" "}
					<button type="button" className="font-medium underline" onClick={() => void query.refetch()}>
						<Trans>Try again</Trans>
					</button>
				</p>
			</SettingsSection>
		);
	if (!query.data) return null;
	return (
		<RoutingForm
			routing={query.data}
			saving={save.isPending}
			checking={recheck.isPending}
			onRecheck={() => recheck.mutate()}
			onSave={(next) => save.mutate(next)}
		/>
	);
}

type Save = { privacyMode: Routing["privacyMode"]; monthlyCapUsd: number | null };

export function RoutingForm({
	routing,
	saving,
	checking,
	onRecheck,
	onSave,
}: {
	routing: Routing;
	saving: boolean;
	checking: boolean;
	onRecheck: () => void;
	onSave: (next: Save) => void;
}) {
	const { t, i18n } = useLingui();
	const { local, spend, privacyMode } = routing;
	const dollars = (micros: number) => i18n.number(micros / 1_000_000, { style: "currency", currency: "USD" });
	const ownCap = spend.ownCapMicros === null ? "" : String(spend.ownCapMicros / 1_000_000);
	const [cap, setCap] = useState(ownCap);
	const parsed = cap.trim() === "" ? null : Number(cap);
	const capValid = parsed === null || (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100_000);
	const model = local.model ?? "";
	const localState = {
		ready: t`Ready: ${model}`,
		"not-configured": t`No local model is set up on this server`,
		unreachable: t`The local model server isn't answering`,
		"model-missing": t`The local model server doesn't have ${model}`,
	}[local.state];
	const checked = local.checkedAt ? i18n.date(local.checkedAt, { timeStyle: "short" }) : null;
	const latency = local.latencyMs === null ? null : i18n.number(local.latencyMs);
	const health =
		checked === null
			? localState
			: latency === null
				? t`${localState} · checked at ${checked}`
				: t`${localState} · model list answered in ${latency} ms at ${checked}`;
	const taskName = {
		classification: t`Sorting and suggestions`,
		extraction: t`Reading postings and files`,
		summary: t`Summaries`,
		"query-understanding": t`Search sentences`,
		"realtime-assist": t`Quick writing help and replies`,
		tailoring: t`Tailoring and drafting`,
		"final-analysis": t`Fit and writing review`,
		"complex-review": t`Interview practice and coaching`,
	};
	const unavailable = {
		"local-not-configured": t`No local model on this server`,
		"local-unreachable": t`Local model isn't answering`,
		"local-model-missing": t`Local model isn't installed`,
		"no-connection": t`No AI connection`,
		"privacy-local-only": t`Off while local models only is on`,
	};
	const routes = {
		local: t`Local model`,
		connection: t`Your connection`,
		rules: t`Rules, no model`,
		none: t`Unavailable`,
	};
	const working = routing.tasks.filter((task) => task.available).length;
	const total = routing.tasks.length;
	const connection = {
		none: t`No working connection, so AI features are unavailable`,
		local: t`Your connection is this server's local model`,
		remote: t`Your connection sends data to an outside provider`,
	}[routing.connection];
	const capText = spend.effectiveCapMicros === null ? null : dollars(spend.effectiveCapMicros);
	const spent = dollars(spend.monthMicros);

	return (
		<SettingsSection title={<Trans>Where AI runs</Trans>} id="ai-routing">
			<SettingsRow title={<Trans>Local model</Trans>} description={health}>
				{local.state !== "not-configured" && (
					<TextAction aria-label={t`Check the local model again`} disabled={checking} onClick={onRecheck}>
						<Trans>Check again</Trans>
					</TextAction>
				)}
			</SettingsRow>
			<SettingsRow title={<Trans>Your AI features</Trans>} description={connection} />
			<details className="border-b border-line py-2.5 text-[13px]/[18px]">
				<summary className="w-fit cursor-pointer font-medium text-accent-text">
					<Trans>
						What can run now: {working} of {total} kinds of AI work
					</Trans>
				</summary>
				<dl className="grid gap-2 pt-3">
					{routing.tasks.map((task) => (
						<div key={task.task} className="flex flex-wrap justify-between gap-x-4">
							<dt className="text-ink">{taskName[task.task]}</dt>
							<dd className="text-ink-3">
								{task.reason ? unavailable[task.reason as keyof typeof unavailable] : routes[task.route]}
							</dd>
						</div>
					))}
				</dl>
			</details>
			<SwitchRow
				label={<Trans>Local models only</Trans>}
				description={
					<Trans>
						No AI request leaves for an outside provider. Features that need one say they're unavailable. Web search is
						a separate setting.
					</Trans>
				}
				checked={privacyMode === "local-only"}
				disabled={saving}
				onCheckedChange={(checked) =>
					onSave({
						privacyMode: checked ? "local-only" : "standard",
						monthlyCapUsd: spend.ownCapMicros === null ? null : spend.ownCapMicros / 1_000_000,
					})
				}
			/>
			<form
				className="grid gap-1.5"
				onSubmit={(event) => {
					event.preventDefault();
					if (capValid) onSave({ privacyMode, monthlyCapUsd: parsed });
				}}
			>
				<label htmlFor="ai-cap" className="text-sm font-medium">
					<Trans>Monthly spending cap (US dollars)</Trans>
				</label>
				<div className="flex gap-2">
					<Input
						id="ai-cap"
						inputMode="decimal"
						className="max-w-40"
						value={cap}
						placeholder={t`No cap`}
						aria-invalid={!capValid}
						aria-describedby="ai-cap-help"
						onChange={(event) => setCap(event.target.value)}
					/>
					<Button type="submit" variant="secondary" disabled={saving || !capValid || cap === ownCap}>
						<Trans>Save cap</Trans>
					</Button>
				</div>
				<p id="ai-cap-help" className="text-[13px]/[18px] text-ink-3">
					{capText === null ? (
						<Trans>Estimated this month: {spent}. No cap is set.</Trans>
					) : (
						<Trans>
							Estimated this month: {spent} of {capText}.
						</Trans>
					)}{" "}
					<Trans>It's an estimate from this server's price list, not your provider's bill.</Trans>
					{spend.unpricedRequests > 0 && (
						<>
							{" "}
							<Trans>Some requests have no price here and aren't counted.</Trans>
						</>
					)}
				</p>
			</form>
		</SettingsSection>
	);
}
