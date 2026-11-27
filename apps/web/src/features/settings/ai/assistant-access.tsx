import type { AssistantActivity, AssistantPolicy } from "@reactive-resume/schema/assistant-access";
import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ASSISTANT_ACTIVITY_DAYS, CONTACT_FILE_TOOLS } from "@reactive-resume/schema/assistant-access";
import { SwitchRow } from "@reactive-resume/ui/components/switch";
import { SettingsRow, SettingsSection, TextAction } from "../section";
import { useConfirm } from "@/hooks/use-confirm";
import { toastError } from "@/libs/error-message";
import { client, orpc } from "@/libs/orpc/client";

const SHOWN = 20;

/** What connected assistants may do, and what they did. Changes work only from this browser, never from a key. */
export function AssistantAccessSection() {
	const queryClient = useQueryClient();
	const confirm = useConfirm();
	const { i18n } = useLingui();
	const options = orpc.assistantAccess.get.queryOptions({ input: {} });
	const access = useQuery(options);
	const refresh = () => queryClient.invalidateQueries({ queryKey: options.queryKey });
	const save = useMutation({
		mutationFn: (policy: AssistantPolicy) => client.assistantAccess.save(policy),
		onSuccess: refresh,
		onError: (error) => toastError(error, t`Couldn't save. Nothing changed.`),
	});
	const clear = useMutation({
		mutationFn: () => client.assistantAccess.clearActivity({}),
		onSuccess: refresh,
		onError: (error) => toastError(error, t`Couldn't clear the log. Try again.`),
	});

	const title = <Trans>Assistant access</Trans>;
	if (!access.data)
		return (
			<SettingsSection id="assistant-access" title={title}>
				{access.isError ? (
					<p role="alert" className="text-[13px]/[18px] text-danger-text">
						<Trans>Couldn't read these settings. Reload to try again.</Trans>
					</p>
				) : (
					<p role="status" className="py-4 text-[13px]/[18px] text-ink-3">
						<Trans>Loading…</Trans>
					</p>
				)}
			</SettingsSection>
		);

	const { policy, activity } = access.data;
	const set = (change: Partial<AssistantPolicy>) => save.mutate({ ...policy, ...change });
	const without = (list: string[], name: string) => list.filter((entry) => entry !== name);
	const allow = (name: string) =>
		set({
			allowedTools: [...without(policy.allowedTools, name), name],
			blockedTools: without(policy.blockedTools, name),
		});
	const block = (name: string) =>
		set({
			blockedTools: [...without(policy.blockedTools, name), name],
			allowedTools: without(policy.allowedTools, name),
		});

	const outcome = { ok: t`Ran`, error: t`Failed`, refused: t`Refused` };
	const kind = { read: t`read`, write: t`add`, destructive: t`change or delete`, external: t`outside this account` };
	const through = { apiKey: t`API key`, bearer: t`signed-in app`, session: t`browser` };

	/** The one thing the owner can do about a call: stop a tool that ran, or approve one that was refused. */
	const action = (entry: AssistantActivity) => {
		const { name } = entry;
		if (policy.blockedTools.includes(name)) return null;
		if (entry.outcome !== "refused")
			return (
				<TextAction aria-label={t`Block ${name}`} disabled={save.isPending} onClick={() => block(name)}>
					<Trans>Block</Trans>
				</TextAction>
			);
		// Approval can't lift hidden contact details, so it isn't offered for files.
		if (policy.allowedTools.includes(name) || (policy.hideContact && CONTACT_FILE_TOOLS.has(name))) return null;
		return (
			<TextAction
				aria-label={t`Allow ${name}`}
				disabled={save.isPending}
				onClick={async () => {
					if (
						await confirm(t`Allow “${name}”?`, {
							description: t`Every connected assistant can then run it without asking again.`,
							confirmText: t`Allow`,
						})
					)
						allow(name);
				}}
			>
				<Trans>Allow</Trans>
			</TextAction>
		);
	};

	return (
		<SettingsSection id="assistant-access" title={title}>
			<p className="pb-2.5 text-[13px]/[18px] text-ink-3">
				<Trans>
					Limits for AI clients connected through MCP, on top of what their key or sign-in allows. Reading is always
					allowed unless you block a tool. The REST API isn't limited by these: use a read-only key there.
				</Trans>
			</p>
			<SwitchRow
				label={<Trans>Add records</Trans>}
				description={<Trans>New resumes, letters, applications and notes.</Trans>}
				checked={policy.write}
				disabled={save.isPending}
				onCheckedChange={(write) => set({ write })}
			/>
			<SwitchRow
				label={<Trans>Change or delete existing records</Trans>}
				description={<Trans>Edits, moves to Trash and permanent deletion.</Trans>}
				checked={policy.destructive}
				disabled={save.isPending}
				onCheckedChange={(destructive) => set({ destructive })}
			/>
			<SwitchRow
				label={<Trans>Act outside this account</Trans>}
				description={<Trans>Anything that publishes, or calls an AI provider or the web.</Trans>}
				checked={policy.external}
				disabled={save.isPending}
				onCheckedChange={(external) => set({ external })}
			/>
			<SwitchRow
				label={<Trans>Hide contact details</Trans>}
				description={
					<Trans>
						Email addresses and phone fields are replaced, and PDF links are refused. A phone number written inside
						other text isn't detected.
					</Trans>
				}
				checked={policy.hideContact}
				disabled={save.isPending}
				onCheckedChange={(hideContact) => set({ hideContact })}
			/>

			{(policy.allowedTools.length > 0 || policy.blockedTools.length > 0) && (
				<ul aria-label={t`Tools you decided about`} className="group/list flex flex-col pt-2">
					{[
						...policy.allowedTools.map((name) => ({ name, state: t`Always allowed` })),
						...policy.blockedTools.map((name) => ({ name, state: t`Blocked` })),
					].map(({ name, state }) => (
						<li key={name}>
							<SettingsRow
								title={<span className="font-mono [overflow-wrap:anywhere]">{name}</span>}
								description={state}
							>
								<TextAction
									aria-label={t`Remove the decision about ${name}`}
									disabled={save.isPending}
									onClick={() =>
										set({
											allowedTools: without(policy.allowedTools, name),
											blockedTools: without(policy.blockedTools, name),
										})
									}
								>
									<Trans>Remove</Trans>
								</TextAction>
							</SettingsRow>
						</li>
					))}
				</ul>
			)}

			<div className="flex flex-wrap items-baseline justify-between gap-2 pt-4">
				<h3 className="text-sm font-medium">
					<Trans>Recent calls</Trans>
				</h3>
				{activity.length > 0 && (
					<TextAction
						disabled={clear.isPending}
						onClick={async () => {
							if (
								await confirm(t`Clear the activity log?`, {
									description: t`This removes the record of what assistants did. It cannot be undone.`,
									confirmText: t`Clear log`,
									variant: "danger",
								})
							)
								clear.mutate();
						}}
					>
						<Trans>Clear log</Trans>
					</TextAction>
				)}
			</div>
			<p className="pb-1 text-xs/4 text-ink-3">
				<Trans>Tool names and results only, never what was sent. Kept for {ASSISTANT_ACTIVITY_DAYS} days.</Trans>
			</p>
			{activity.length === 0 ? (
				<p className="py-3 text-[13px]/[18px] text-ink-3">
					<Trans>No assistant has called anything.</Trans>
				</p>
			) : (
				<ul aria-label={t`Recent calls`} className="group/list flex flex-col">
					{activity.slice(0, SHOWN).map((entry) => (
						<li key={entry.id}>
							<SettingsRow
								title={<span className="font-mono [overflow-wrap:anywhere]">{entry.name}</span>}
								description={`${outcome[entry.outcome]} · ${kind[entry.category]} · ${through[entry.method]} · ${i18n.date(entry.createdAt, { dateStyle: "medium", timeStyle: "short" })}`}
							>
								{action(entry)}
							</SettingsRow>
						</li>
					))}
				</ul>
			)}
		</SettingsSection>
	);
}
