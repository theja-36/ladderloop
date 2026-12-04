import type { AutopilotKind, AutopilotSettings } from "@reactive-resume/schema/autopilot";
import { t } from "@lingui/core/macro";
import { Plural, Trans } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AUTOPILOT_MAX_PER_DAY } from "@reactive-resume/schema/autopilot";
import { Button } from "@reactive-resume/ui/components/button";
import { Checkbox } from "@reactive-resume/ui/components/checkbox";
import { Input } from "@reactive-resume/ui/components/input";
import { Label } from "@reactive-resume/ui/components/label";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { SwitchRow } from "@reactive-resume/ui/components/switch";
import {
	draftFromSettings,
	draftProblem,
	isForbidden,
	parseCountries,
	settingsPatch,
	type SettingsDraft,
} from "./logic";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

const kindLabel = (kind: AutopilotKind) =>
	({
		"full-time": t`Full-time`,
		"part-time": t`Part-time`,
		internship: t`Internship`,
		contract: t`Contract`,
	})[kind];
const KINDS: AutopilotKind[] = ["full-time", "part-time", "internship", "contract"];

function Field({
	label,
	hint,
	htmlFor,
	children,
}: {
	label: string;
	hint?: string;
	htmlFor: string;
	children: React.ReactNode;
}) {
	return (
		<div className="grid gap-1.5">
			<Label htmlFor={htmlFor}>{label}</Label>
			{children}
			{hint && <p className="text-[13px]/[18px] text-ink-3">{hint}</p>}
		</div>
	);
}

function SettingsForm({ saved }: { saved: AutopilotSettings }) {
	const queryClient = useQueryClient();
	const [draft, setDraft] = useState<SettingsDraft>(() => draftFromSettings(saved));
	const [forbidden, setForbidden] = useState(false);
	const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
	const patch = settingsPatch(saved, draft);
	const problem = draftProblem(draft);
	const dirty = Object.keys(patch).length > 0;
	const store = (settings: AutopilotSettings) => {
		queryClient.setQueryData(orpc.autopilot.settings.get.queryKey({ input: {} }), settings);
		void queryClient.invalidateQueries({ queryKey: orpc.autopilot.counts.key() });
	};
	const update = useMutation({
		...orpc.autopilot.settings.update.mutationOptions(),
		onSuccess: (settings) => {
			setForbidden(false);
			store(settings);
			setDraft(draftFromSettings(settings));
		},
		onError: (error) => {
			if (isForbidden(error)) setForbidden(true);
			else toastError(error, t`Couldn't save these settings. Try again.`, { allowServerMessage: true });
		},
	});
	const removeEmployer = useMutation({
		...orpc.autopilot.settings.update.mutationOptions(),
		onSuccess: store,
		onError: (error) => toastError(error, t`Couldn't change this. Try again.`),
	});
	const set = <K extends keyof SettingsDraft>(key: K, value: SettingsDraft[K]) =>
		setDraft((old) => ({ ...old, [key]: value }));
	const toggleKind = (kind: AutopilotKind, on: boolean) =>
		set("kinds", on ? [...draft.kinds, kind] : draft.kinds.filter((value) => value !== kind));
	const countries = parseCountries(draft.countries);

	return (
		<form
			className="grid gap-4"
			onSubmit={(event) => {
				event.preventDefault();
				if (!problem && dirty) update.mutate(patch);
			}}
		>
			<SwitchRow
				size="row"
				label={<Trans>Autopilot</Trans>}
				description={
					draft.enabled ? (
						<Trans>On. It starts from the moment you save: listings seen before are never prepared.</Trans>
					) : (
						<Trans>
							Off. When you turn it on it starts from that moment, and never goes back to listings seen earlier.
						</Trans>
					)
				}
				checked={draft.enabled}
				onCheckedChange={(checked) => set("enabled", checked)}
			/>
			{forbidden && (
				<p
					role="alert"
					className="rounded-xl border-[1.5px] border-outline bg-warn-soft px-3.5 py-3 text-sm/5 text-warn-text"
				>
					<Trans>
						Autopilot can only be turned on from the app while you are signed in, not from an API key or an assistant.
						Sign in here and try again.
					</Trans>
				</p>
			)}

			<div className="grid gap-4 sm:grid-cols-2">
				<Field
					label={t`Most per day`}
					htmlFor="autopilot-max"
					hint={t`Between 1 and ${AUTOPILOT_MAX_PER_DAY}. Each one is a packet you have to review.`}
				>
					<Input
						id="autopilot-max"
						type="number"
						inputMode="numeric"
						min={1}
						max={AUTOPILOT_MAX_PER_DAY}
						value={Number.isNaN(draft.maxPerDay) ? "" : draft.maxPerDay}
						aria-invalid={problem === "max" || undefined}
						onChange={(event) => set("maxPerDay", Number.parseInt(event.target.value, 10))}
					/>
				</Field>
				<Field
					label={t`Minimum strength`}
					htmlFor="autopilot-strength"
					hint={
						draft.minStrength === "strong"
							? t`Meets at least four of your criteria and leaves at most one unstated.`
							: draft.minStrength === "good"
								? t`Meets your saved search and none of your criteria is unmet.`
								: t`Anything that passes a saved search of yours.`
					}
				>
					<NativeSelect
						id="autopilot-strength"
						value={draft.minStrength}
						onChange={(event) => set("minStrength", event.target.value as SettingsDraft["minStrength"])}
					>
						<option value="any">{t`Any match`}</option>
						<option value="good">{t`Good match`}</option>
						<option value="strong">{t`Strong match`}</option>
					</NativeSelect>
				</Field>
			</div>

			<fieldset className="grid gap-2">
				<legend className="pb-1 text-sm font-medium text-ink">
					<Trans>Kinds of role</Trans>
				</legend>
				<div className="flex flex-wrap gap-x-5 gap-y-1">
					{KINDS.map((kind) => (
						<label key={kind} className="flex min-h-9 items-center gap-2 text-sm text-ink">
							<Checkbox
								checked={draft.kinds.includes(kind)}
								onCheckedChange={(checked) => toggleKind(kind, checked === true)}
							/>
							{kindLabel(kind)}
						</label>
					))}
				</div>
				{problem === "kinds" && (
					<p role="alert" className="text-[13px]/[18px] text-danger-text">
						<Trans>Choose at least one kind of role.</Trans>
					</p>
				)}
			</fieldset>

			<Field
				label={t`Countries`}
				htmlFor="autopilot-countries"
				hint={t`Two-letter codes separated by commas, like GB, IE. Leave it empty for no country limit.`}
			>
				<Input
					id="autopilot-countries"
					value={draft.countries}
					autoCapitalize="characters"
					spellCheck={false}
					aria-invalid={problem === "countries" || undefined}
					onChange={(event) => set("countries", event.target.value)}
				/>
				{problem === "countries" && (
					<p role="alert" className="text-[13px]/[18px] text-danger-text">
						{countries.invalid.length > 0 ? (
							<Trans>Not a two-letter country code: {countries.invalid.join(", ")}.</Trans>
						) : (
							<Trans>At most 10 countries.</Trans>
						)}
					</p>
				)}
			</Field>

			<SwitchRow
				label={<Trans>Only employers on a sponsor register</Trans>}
				description={
					<Trans>
						Skips employers not found on a register we hold. If none is loaded yet, nothing will match, so leave this
						off until one is.
					</Trans>
				}
				checked={draft.onlySponsorRegister}
				onCheckedChange={(checked) => set("onlySponsorRegister", checked)}
			/>

			<div className="grid gap-2">
				<SwitchRow
					label={<Trans>Quiet hours</Trans>}
					description={<Trans>Nothing is prepared and no notice is written during these hours.</Trans>}
					checked={draft.quietHours.enabled}
					onCheckedChange={(checked) => set("quietHours", { ...draft.quietHours, enabled: checked })}
				/>
				{draft.quietHours.enabled && (
					<div className="grid gap-3 sm:grid-cols-2">
						<Field label={t`From`} htmlFor="autopilot-quiet-start">
							<Input
								id="autopilot-quiet-start"
								type="time"
								value={draft.quietHours.start}
								onChange={(event) => set("quietHours", { ...draft.quietHours, start: event.target.value })}
							/>
						</Field>
						<Field label={t`Until`} htmlFor="autopilot-quiet-end">
							<Input
								id="autopilot-quiet-end"
								type="time"
								value={draft.quietHours.end}
								onChange={(event) => set("quietHours", { ...draft.quietHours, end: event.target.value })}
							/>
						</Field>
						<p className="text-[13px]/[18px] text-ink-3 sm:col-span-2">
							<Trans>Time zone: {draft.quietHours.timezone}.</Trans>{" "}
							{browserZone !== draft.quietHours.timezone && (
								<button
									type="button"
									className="underline"
									onClick={() => set("quietHours", { ...draft.quietHours, timezone: browserZone })}
								>
									<Trans>Use {browserZone}</Trans>
								</button>
							)}
						</p>
					</div>
				)}
			</div>

			<div className="flex flex-wrap items-center gap-3">
				<Button type="submit" disabled={!dirty || problem !== null} loading={update.isPending}>
					<Trans>Save settings</Trans>
				</Button>
				{dirty && (
					<Button type="button" variant="ghost" onClick={() => setDraft(draftFromSettings(saved))}>
						<Trans>Discard changes</Trans>
					</Button>
				)}
			</div>

			<section aria-labelledby="autopilot-excluded" className="grid gap-2 border-t border-line pt-4">
				<h3 id="autopilot-excluded" className="text-sm font-semibold text-ink">
					<Trans>Employers you excluded</Trans>
				</h3>
				{saved.excludedEmployers.length === 0 ? (
					<p className="text-[13px]/[18px] text-ink-3">
						<Trans>None. When you dismiss an application you can stop autopilot preparing for that employer.</Trans>
					</p>
				) : (
					<ul className="grid gap-1.5">
						{saved.excludedEmployers.map((employer) => (
							<li key={employer.norm} className="flex items-center justify-between gap-3 text-sm">
								<span className="min-w-0 [overflow-wrap:anywhere] text-ink">{employer.label}</span>
								<Button
									type="button"
									variant="ghost"
									size="sm"
									disabled={removeEmployer.isPending}
									aria-label={t`Allow ${employer.label} again`}
									onClick={() => removeEmployer.mutate({ removeExcludedEmployers: [employer.norm] })}
								>
									<Trans>Allow again</Trans>
								</Button>
							</li>
						))}
					</ul>
				)}
				{saved.excludedEmployers.length > 0 && (
					<p className="text-[13px]/[18px] text-ink-3">
						<Plural
							value={saved.excludedEmployers.length}
							one="# employer is skipped."
							other="# employers are skipped."
						/>
					</p>
				)}
			</section>
		</form>
	);
}

/** Autopilot's choices. Reads the saved settings and sends only what changed. */
export function AutopilotSettingsPanel() {
	const settings = useQuery(orpc.autopilot.settings.get.queryOptions({ input: {} }));
	if (settings.isPending) return <CareerLoading />;
	if (settings.isError) return <CareerLoadError onRetry={() => void settings.refetch()} />;
	return <SettingsForm saved={settings.data} />;
}
