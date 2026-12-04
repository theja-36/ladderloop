import type { AutopilotSettings } from "@reactive-resume/schema/autopilot";
import type { Template } from "@reactive-resume/schema/templates";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { templateSchema } from "@reactive-resume/schema/templates";
import { Button } from "@reactive-resume/ui/components/button";
import { Input } from "@reactive-resume/ui/components/input";
import { Label } from "@reactive-resume/ui/components/label";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { SwitchRow } from "@reactive-resume/ui/components/switch";
import { cn } from "@reactive-resume/utils/style";
import { isForbidden } from "./logic";
import { toastError } from "@/libs/error-message";
import { client, orpc } from "@/libs/orpc/client";

type Patch = Parameters<typeof client.autopilot.settings.update>[0];

/**
 * Sending by email (D-084), follow-ups (D-085), the weekly LinkedIn list and the resume design. Each switch saves on its
 * own. Switching sending or follow-ups on records a consent and needs this signed-in session; switching off is always
 * one tap.
 */
export function SendingPanel({ saved }: { saved: AutopilotSettings }) {
	const queryClient = useQueryClient();
	const mail = useQuery(orpc.mail.status.queryOptions({ input: {} }));
	const [match, setMatch] = useState(String(saved.autoSend.minMatch));
	const [format, setFormat] = useState(String(saved.autoSend.minFormat));
	const update = useMutation({
		mutationFn: (patch: Patch) => client.autopilot.settings.update(patch),
		onSuccess: (next) => queryClient.setQueryData(orpc.autopilot.settings.get.queryKey({ input: {} }), next),
		onError: (error) =>
			toastError(
				error,
				isForbidden(error)
					? t`Turn this on from the web app, signed in.`
					: t`Couldn't save. Try again; nothing changed.`,
			),
	});
	const connect = useMutation({
		mutationFn: () => client.mail.connect({ returnTo: "/dashboard/autopilot" }),
		onSuccess: ({ url }) => window.location.assign(url),
		onError: (error) => toastError(error, t`Couldn't start connecting Gmail. Try again.`),
	});
	const disconnect = useMutation({
		mutationFn: () => client.mail.disconnect({}),
		onSuccess: () => void queryClient.invalidateQueries({ queryKey: orpc.mail.status.key() }),
		onError: (error) => toastError(error, t`Couldn't disconnect Gmail. Try again.`),
	});
	const status = mail.data;
	const canSend = Boolean(status?.canSend);
	const numberOk = (value: string, min: number) => {
		const n = Number(value);
		return Number.isInteger(n) && n >= min && n <= 100;
	};

	return (
		<div className="grid gap-5">
			<section aria-labelledby="gmail-heading" className="grid gap-2 card p-4">
				<h3 id="gmail-heading" className="text-sm font-semibold text-ink">
					<Trans>Your Gmail</Trans>
				</h3>
				{!status ? null : !status.available ? (
					<p className="text-sm text-ink-2">
						<Trans>Gmail isn't set up on this server yet, so nothing can be sent or read for you.</Trans>
					</p>
				) : status.connected ? (
					<div className="flex flex-wrap items-center justify-between gap-3">
						<p className="text-sm text-ink-2">
							{status.broken ? (
								<Trans>Google stopped accepting the connection for {status.address}. Connect again.</Trans>
							) : (
								<Trans>Connected: {status.address}. Applications and follow-ups go from here.</Trans>
							)}
						</p>
						<div className="flex gap-2">
							{status.broken && (
								<Button size="sm" loading={connect.isPending} onClick={() => connect.mutate()}>
									<Trans>Connect again</Trans>
								</Button>
							)}
							<Button size="sm" variant="secondary" loading={disconnect.isPending} onClick={() => disconnect.mutate()}>
								<Trans>Disconnect</Trans>
							</Button>
						</div>
					</div>
				) : (
					<div className="grid gap-2">
						<p className="text-sm text-ink-2">
							<Trans>
								Connect Gmail to send applications to employers that ask for them by email, to follow up, and to hear at
								once when an employer replies. Only those threads are read.
							</Trans>
						</p>
						<div>
							<Button size="sm" loading={connect.isPending} onClick={() => connect.mutate()}>
								<Trans>Connect Gmail</Trans>
							</Button>
						</div>
					</div>
				)}
			</section>

			<div className="grid gap-3">
				<SwitchRow
					label={<Trans>Send applications by email for me</Trans>}
					description={
						<Trans>
							Only for postings that ask for applications by email, to the employer's own address, when both scores
							reach your limits and the letter needs nothing from you. Everything else waits for your approval. Uses
							your daily limit.
						</Trans>
					}
					checked={saved.autoSend.enabled}
					disabled={update.isPending || (!canSend && !saved.autoSend.enabled)}
					onCheckedChange={(checked) => update.mutate({ autoSend: { enabled: checked } })}
				/>
				<div className="grid gap-3 sm:grid-cols-2">
					<div className="grid gap-1.5">
						<Label htmlFor="autosend-match">
							<Trans>Lowest match score (30-100)</Trans>
						</Label>
						<Input
							id="autosend-match"
							type="number"
							min={30}
							max={100}
							value={match}
							onChange={(event) => setMatch(event.target.value)}
							onBlur={() => {
								if (numberOk(match, 30) && Number(match) !== saved.autoSend.minMatch)
									update.mutate({ autoSend: { minMatch: Number(match) } });
							}}
						/>
					</div>
					<div className="grid gap-1.5">
						<Label htmlFor="autosend-format">
							<Trans>Lowest format score (50-100)</Trans>
						</Label>
						<Input
							id="autosend-format"
							type="number"
							min={50}
							max={100}
							value={format}
							onChange={(event) => setFormat(event.target.value)}
							onBlur={() => {
								if (numberOk(format, 50) && Number(format) !== saved.autoSend.minFormat)
									update.mutate({ autoSend: { minFormat: Number(format) } });
							}}
						/>
					</div>
				</div>
				<SwitchRow
					label={<Trans>Email me a copy</Trans>}
					description={<Trans>The resume that was sent and the skills that were added, to your own Gmail.</Trans>}
					checked={saved.autoSend.copyToMe}
					disabled={update.isPending}
					onCheckedChange={(checked) => update.mutate({ autoSend: { copyToMe: checked } })}
				/>
			</div>

			<div className="grid gap-3 border-t border-line pt-4">
				<SwitchRow
					label={<Trans>Follow up once if nobody replies</Trans>}
					description={
						<Trans>
							One polite message in the same thread, from your Gmail. Never more than one, and never after a reply.
						</Trans>
					}
					checked={saved.followUp.enabled}
					disabled={update.isPending || (!canSend && !saved.followUp.enabled)}
					onCheckedChange={(checked) => update.mutate({ followUp: { enabled: checked } })}
				/>
				<div className="grid max-w-xs gap-1.5">
					<Label htmlFor="followup-days">
						<Trans>Wait before following up</Trans>
					</Label>
					<NativeSelect
						id="followup-days"
						value={String(saved.followUp.afterDays)}
						onChange={(event) => update.mutate({ followUp: { afterDays: Number(event.target.value) } })}
					>
						{[3, 5, 7, 10, 14, 21].map((days) => (
							<option key={days} value={days}>
								{t`${days} days`}
							</option>
						))}
					</NativeSelect>
				</div>
			</div>

			<div className="grid gap-3 border-t border-line pt-4">
				<SwitchRow
					label={<Trans>Weekly LinkedIn list</Trans>}
					description={
						<Trans>A short list each week to keep your LinkedIn current. You make each change yourself.</Trans>
					}
					checked={saved.linkedinWeekly}
					disabled={update.isPending}
					onCheckedChange={(checked) => update.mutate({ linkedinWeekly: checked })}
				/>
			</div>

			<DesignPicker
				value={saved.template}
				disabled={update.isPending}
				onChange={(template) => update.mutate({ template })}
			/>
		</div>
	);
}

/** The resume design used when autopilot sends or scores. Only the look changes, never the words. */
function DesignPicker({
	value,
	disabled,
	onChange,
}: {
	value: Template | null;
	disabled: boolean;
	onChange: (template: Template | null) => void;
}) {
	return (
		<fieldset className="grid gap-2 border-t border-line pt-4" disabled={disabled}>
			<legend className="text-sm font-semibold text-ink">
				<Trans>Resume design for applications</Trans>
			</legend>
			<p className="text-[13px]/[18px] text-ink-3">
				<Trans>Don't like how your resume looks? Pick a design; only the look changes, never the words.</Trans>
			</p>
			<div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
				<button
					type="button"
					aria-pressed={value === null}
					onClick={() => onChange(null)}
					className={cn(
						"grid aspect-[3/4] place-items-center rounded-md border-[1.5px] p-2 text-center text-xs",
						value === null ? "border-ink bg-accent-soft" : "border-line",
					)}
				>
					<Trans>Keep each resume's own</Trans>
				</button>
				{templateSchema.options.map((name) => (
					<button
						key={name}
						type="button"
						aria-pressed={value === name}
						aria-label={t`Design ${name}`}
						onClick={() => onChange(name)}
						className={cn(
							"overflow-hidden rounded-md border-[1.5px]",
							value === name ? "border-ink ring-2 ring-accent" : "border-line",
						)}
					>
						<img
							src={`/templates/jpg/${name}.jpg`}
							alt=""
							loading="lazy"
							className="aspect-[3/4] w-full object-cover"
						/>
					</button>
				))}
			</div>
		</fieldset>
	);
}
