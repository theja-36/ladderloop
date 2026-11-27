import type { ListingQuery } from "@reactive-resume/schema/listings";
import type { ReactNode } from "react";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useId } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { Input } from "@reactive-resume/ui/components/input";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { SegmentedControl, SegmentedControlItem } from "@reactive-resume/ui/components/segmented-control";
import { activeFilterCount } from "./format";
import { CurrencySelect } from "@/features/career/currency-select";
import { SearchRegionsField } from "@/features/career/knowledge/search-regions-field";
import { ListField } from "@/features/onboarding/onboarding-page";

type Props = {
	query: ListingQuery;
	onChange: (next: ListingQuery) => void;
	onClear: () => void;
	/** The person's saved unknowns choice, shown as the starting point when this search does not override it. */
	defaultPolicy: "include" | "exclude";
};

const ARRANGEMENTS = [
	{ value: "remote", label: () => t`Remote` },
	{ value: "hybrid", label: () => t`Hybrid` },
	{ value: "onsite", label: () => t`On-site` },
] as const;
const TYPES = [
	{ value: "full-time", label: () => t`Full-time` },
	{ value: "part-time", label: () => t`Part-time` },
	{ value: "contract", label: () => t`Contract` },
	{ value: "temporary", label: () => t`Temporary` },
	{ value: "apprenticeship", label: () => t`Apprenticeship` },
] as const;

function Field({ label, children, hint }: { label: string; children: (id: string) => ReactNode; hint?: string }) {
	const id = useId();
	return (
		<div className="grid gap-1.5">
			<label htmlFor={id} className="text-[13px]/[18px] font-medium text-ink-2">
				{label}
			</label>
			{children(id)}
			{hint && <p className="text-[13px]/[18px] text-ink-3">{hint}</p>}
		</div>
	);
}

function Group({ title, children }: { title: string; children: ReactNode }) {
	return (
		<fieldset className="grid gap-3 border-b border-line pb-5 last:border-b-0">
			<legend className="pb-1 text-sm font-semibold text-ink">{title}</legend>
			{children}
		</fieldset>
	);
}

function toggle<T extends string>(list: readonly T[] | undefined, value: T): T[] {
	const current = list ?? [];
	return current.includes(value) ? current.filter((entry) => entry !== value) : [...current, value];
}

const numberOrUndefined = (value: string) => {
	const parsed = Number(value);
	return value.trim() === "" || !Number.isFinite(parsed) || parsed < 0 ? undefined : parsed;
};

export function FilterPanel({ query, onChange, onClear, defaultPolicy }: Props) {
	const set = (patch: Partial<ListingQuery>) => {
		const next: Record<string, unknown> = { ...query, ...patch };
		for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key];
		onChange(next as ListingQuery);
	};
	const policy = query.unknowns ?? defaultPolicy;
	const count = activeFilterCount(query);

	return (
		<div className="grid gap-5">
			<Group title={t`What`}>
				<Field label={t`Search words`}>
					{(id) => (
						<Input
							id={id}
							value={query.q ?? ""}
							maxLength={200}
							placeholder={t`e.g. data pipeline`}
							onChange={(event) => set({ q: event.target.value || undefined })}
						/>
					)}
				</Field>
				<ListField
					label={t`Roles`}
					value={query.roles ?? []}
					onChange={(roles) => set({ roles: roles.length ? roles : undefined })}
					placeholder={t`e.g. Data analyst`}
					max={30}
				/>
				<SegmentedControl
					aria-label={t`Jobs or internships`}
					value={query.kind ?? "both"}
					onValueChange={(value) => set({ kind: value === "both" ? undefined : (value as "job" | "internship") })}
				>
					<SegmentedControlItem value="both">
						<Trans>Both</Trans>
					</SegmentedControlItem>
					<SegmentedControlItem value="job">
						<Trans>Jobs</Trans>
					</SegmentedControlItem>
					<SegmentedControlItem value="internship">
						<Trans>Internships</Trans>
					</SegmentedControlItem>
				</SegmentedControl>
				<Field label={t`Experience level`}>
					{(id) => (
						<NativeSelect
							id={id}
							value={query.experienceLevel ?? ""}
							onChange={(event) =>
								set({ experienceLevel: (event.target.value || undefined) as ListingQuery["experienceLevel"] })
							}
						>
							<option value="">{t`Any`}</option>
							<option value="student">{t`Student or intern`}</option>
							<option value="entry">{t`Entry level`}</option>
							<option value="mid">{t`Mid level`}</option>
							<option value="senior">{t`Senior`}</option>
						</NativeSelect>
					)}
				</Field>
				<ListField
					label={t`Skills`}
					value={query.skills ?? []}
					onChange={(skills) => set({ skills: skills.length ? skills : undefined })}
					placeholder={t`e.g. SQL`}
					max={30}
				/>
			</Group>

			<Group title={t`Where`}>
				<SearchRegionsField
					value={query.countries ?? []}
					onChange={(countries) => set({ countries: countries.length ? countries : undefined })}
				/>
				<ListField
					label={t`Cities`}
					value={query.cities ?? []}
					onChange={(cities) => set({ cities: cities.length ? cities : undefined })}
					placeholder={t`e.g. Manchester`}
					max={10}
				/>
				<Field label={t`Within (km) of those cities`} hint={t`Used only for cities we can place on a map.`}>
					{(id) => (
						<Input
							id={id}
							inputMode="numeric"
							value={query.radiusKm ?? ""}
							placeholder="0"
							onChange={(event) => {
								const value = numberOrUndefined(event.target.value);
								set({ radiusKm: value === undefined ? undefined : Math.min(500, Math.round(value)) });
							}}
						/>
					)}
				</Field>
				<fieldset className="flex flex-wrap gap-x-5 gap-y-2">
					<legend className="sr-only">
						<Trans>Remote, hybrid or on-site</Trans>
					</legend>
					{ARRANGEMENTS.map((option) => (
						<label key={option.value} className="flex min-h-8 cursor-pointer items-center gap-2 text-sm text-ink">
							<input
								type="checkbox"
								checked={query.arrangements?.includes(option.value) ?? false}
								onChange={() => {
									const next = toggle(query.arrangements, option.value);
									set({ arrangements: next.length ? next : undefined });
								}}
								className="size-4 accent-[var(--accent)]"
							/>
							{option.label()}
						</label>
					))}
				</fieldset>
			</Group>

			<Group title={t`Type and timing`}>
				<fieldset className="flex flex-wrap gap-x-5 gap-y-2">
					<legend className="sr-only">
						<Trans>Employment type</Trans>
					</legend>
					{TYPES.map((option) => (
						<label key={option.value} className="flex min-h-8 cursor-pointer items-center gap-2 text-sm text-ink">
							<input
								type="checkbox"
								checked={query.employmentTypes?.includes(option.value) ?? false}
								onChange={() => {
									const next = toggle(query.employmentTypes, option.value);
									set({ employmentTypes: next.length ? next : undefined });
								}}
								className="size-4 accent-[var(--accent)]"
							/>
							{option.label()}
						</label>
					))}
				</fieldset>
				<Field label={t`Posted within`}>
					{(id) => (
						<NativeSelect
							id={id}
							value={query.postedWithinDays ?? ""}
							onChange={(event) => set({ postedWithinDays: numberOrUndefined(event.target.value) })}
						>
							<option value="">{t`Any time`}</option>
							<option value="1">{t`Last day`}</option>
							<option value="7">{t`Last week`}</option>
							<option value="30">{t`Last 30 days`}</option>
						</NativeSelect>
					)}
				</Field>
				<Field label={t`Deadline within (days)`}>
					{(id) => (
						<Input
							id={id}
							inputMode="numeric"
							value={query.deadlineWithinDays ?? ""}
							onChange={(event) => {
								const value = numberOrUndefined(event.target.value);
								set({
									deadlineWithinDays: value === undefined ? undefined : Math.max(1, Math.min(365, Math.round(value))),
								});
							}}
						/>
					)}
				</Field>
				<div className="grid grid-cols-2 gap-3">
					<Field label={t`Internship, at least (weeks)`}>
						{(id) => (
							<Input
								id={id}
								inputMode="numeric"
								value={query.internshipMinWeeks ?? ""}
								onChange={(event) => {
									const value = numberOrUndefined(event.target.value);
									set({ internshipMinWeeks: value === undefined ? undefined : Math.max(1, Math.round(value)) });
								}}
							/>
						)}
					</Field>
					<Field label={t`At most (weeks)`}>
						{(id) => (
							<Input
								id={id}
								inputMode="numeric"
								value={query.internshipMaxWeeks ?? ""}
								onChange={(event) => {
									const value = numberOrUndefined(event.target.value);
									set({ internshipMaxWeeks: value === undefined ? undefined : Math.max(1, Math.round(value)) });
								}}
							/>
						)}
					</Field>
					<Field label={t`Starts after`}>
						{(id) => (
							<Input
								id={id}
								type="date"
								value={query.internshipStartAfter ?? ""}
								onChange={(event) => set({ internshipStartAfter: event.target.value || undefined })}
							/>
						)}
					</Field>
					<Field label={t`Starts before`}>
						{(id) => (
							<Input
								id={id}
								type="date"
								value={query.internshipStartBefore ?? ""}
								onChange={(event) => set({ internshipStartBefore: event.target.value || undefined })}
							/>
						)}
					</Field>
				</div>
			</Group>

			<Group title={t`Pay`}>
				<p className="text-[13px]/[18px] text-ink-3">
					<Trans>
						Compared only with pay the listing publishes, in the same currency and period. Nothing is converted or
						estimated.
					</Trans>
				</p>
				<div className="grid grid-cols-2 gap-3">
					<Field label={t`At least`}>
						{(id) => (
							<Input
								id={id}
								inputMode="decimal"
								value={query.salaryMin ?? ""}
								onChange={(event) => set({ salaryMin: numberOrUndefined(event.target.value) })}
							/>
						)}
					</Field>
					<Field label={t`At most`}>
						{(id) => (
							<Input
								id={id}
								inputMode="decimal"
								value={query.salaryMax ?? ""}
								onChange={(event) => set({ salaryMax: numberOrUndefined(event.target.value) })}
							/>
						)}
					</Field>
					<Field label={t`Currency`}>
						{(id) => (
							<CurrencySelect
								id={id}
								value={query.salaryCurrency ?? ""}
								onChange={(value) => set({ salaryCurrency: value || undefined })}
							/>
						)}
					</Field>
					<Field label={t`Per`}>
						{(id) => (
							<NativeSelect
								id={id}
								value={query.salaryPeriod ?? ""}
								onChange={(event) =>
									set({ salaryPeriod: (event.target.value || undefined) as ListingQuery["salaryPeriod"] })
								}
							>
								<option value="">{t`Any`}</option>
								<option value="hour">{t`Hour`}</option>
								<option value="month">{t`Month`}</option>
								<option value="year">{t`Year`}</option>
							</NativeSelect>
						)}
					</Field>
				</div>
			</Group>

			<Group title={t`Visa sponsorship`}>
				<Field
					label={t`Show listings where`}
					hint={t`Based on what a listing says and on public registers we have imported. This is evidence, not an immigration decision, and a listing that says nothing is "unknown", not "no".`}
				>
					{(id) => (
						<NativeSelect
							id={id}
							value={query.sponsorship ?? "any"}
							onChange={(event) =>
								set({
									sponsorship:
										event.target.value === "any" ? undefined : (event.target.value as ListingQuery["sponsorship"]),
								})
							}
						>
							<option value="any">{t`I don't need to filter on this`}</option>
							<option value="offers">{t`The listing says it offers sponsorship`}</option>
							<option value="registered">{t`The employer is on an imported sponsor register`}</option>
							<option value="not-denied">{t`The listing does not say it refuses sponsorship`}</option>
						</NativeSelect>
					)}
				</Field>
			</Group>

			<Group title={t`Employer and source`}>
				<Field label={t`Employer contains`}>
					{(id) => (
						<Input
							id={id}
							value={query.employer ?? ""}
							maxLength={120}
							onChange={(event) => set({ employer: event.target.value || undefined })}
						/>
					)}
				</Field>
				<Field label={t`Team contains`}>
					{(id) => (
						<Input
							id={id}
							value={query.team ?? ""}
							maxLength={120}
							onChange={(event) => set({ team: event.target.value || undefined })}
						/>
					)}
				</Field>
				<ListField
					label={t`Leave out these companies`}
					value={query.excludeCompanies ?? []}
					onChange={(list) => set({ excludeCompanies: list.length ? list : undefined })}
					placeholder={t`Company name`}
					max={30}
				/>
				<ListField
					label={t`Leave out listings with these words`}
					value={query.excludeKeywords ?? []}
					onChange={(list) => set({ excludeKeywords: list.length ? list : undefined })}
					placeholder={t`e.g. unpaid`}
					max={30}
				/>
			</Group>

			<Group title={t`When a listing doesn't say`}>
				<SegmentedControl
					aria-label={t`Listings that don't say`}
					value={policy}
					onValueChange={(value) => set({ unknowns: value as "include" | "exclude" })}
				>
					<SegmentedControlItem value="include">
						<Trans>Keep them, marked unknown</Trans>
					</SegmentedControlItem>
					<SegmentedControlItem value="exclude">
						<Trans>Hide them</Trans>
					</SegmentedControlItem>
				</SegmentedControl>
				<p className="text-[13px]/[18px] text-ink-3">
					<Trans>
						A listing that leaves out pay, location or sponsorship isn't a "no". Choose whether to keep those in view.
						We always show how many were hidden.
					</Trans>
				</p>
			</Group>

			<div className="flex items-center justify-between gap-3 pt-1">
				<span className="text-[13px] text-ink-3" aria-live="polite">
					{count === 0 ? t`No filters set` : count === 1 ? t`1 filter set` : t`${count} filters set`}
				</span>
				<Button variant="ghost" size="sm" onClick={onClear} disabled={count === 0}>
					<Trans>Clear filters</Trans>
				</Button>
			</div>
		</div>
	);
}
