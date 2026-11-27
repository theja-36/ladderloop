import type { SetupStepId } from "./setup";
import type { EmploymentType, WorkArrangement } from "@reactive-resume/schema/applications/opportunity";
import type { CareerProfileData } from "@reactive-resume/schema/career";
import type { ReactNode } from "react";
import { plural, t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { Link, useNavigate } from "@tanstack/react-router";
import { useId, useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Input } from "@reactive-resume/ui/components/input";
import { SegmentedControl, SegmentedControlItem } from "@reactive-resume/ui/components/segmented-control";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { countryName } from "@reactive-resume/utils/region";
import { cn } from "@reactive-resume/utils/style";
import { addToList, parsePay, payRangeError, resumeStep, SETUP_STEPS } from "./setup";
import { CurrencySelect } from "@/features/career/currency-select";
import { useProfile } from "@/features/career/knowledge/preferences";
import { ResumeFacts } from "@/features/career/knowledge/resume-facts";
import { SearchRegionsField } from "@/features/career/knowledge/search-regions-field";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";

/** The guided search setup: one question at a time, every question skippable, every answer editable later. */
export function OnboardingPage() {
	const { profile, save, isError, retry } = useProfile();
	if (!profile)
		return (
			<div className="mx-auto w-full max-w-[640px] px-4 pt-10">
				{isError ? <CareerLoadError onRetry={retry} /> : <CareerLoading />}
			</div>
		);
	return <Setup profile={profile} save={save} />;
}

type SetupProps = { profile: CareerProfileData; save: (next: Partial<CareerProfileData>) => void };

function Setup({ profile, save }: SetupProps) {
	const navigate = useNavigate();
	const [step, setStep] = useState(() => resumeStep(profile));
	const [summary, setSummary] = useState(false);
	const headingId = useId();
	const total = SETUP_STEPS.length;
	const id = SETUP_STEPS[step] ?? "seeking";
	const position = step + 1;

	const stamp = (status: "in-progress" | "completed" | "skipped", at: number) => ({
		onboarding: { status, step: at, updatedAt: new Date().toISOString() },
	});
	const go = (next: number, patch: Partial<CareerProfileData> = {}) => {
		save({ ...patch, ...stamp("in-progress", Math.min(next, total - 1)) });
		if (next >= total) setSummary(true);
		else setStep(Math.max(0, next));
	};
	const leave = (status: "completed" | "skipped") => {
		save({
			...(status === "completed" ? { unknownsPolicy: profile.unknownsPolicy ?? "include" } : {}),
			...stamp(status, step),
		});
		void navigate({ to: "/dashboard/discover" });
	};

	if (summary)
		return (
			<Frame headingId={headingId} label={t`Your search`} onSkip={undefined}>
				<Summary
					profile={profile}
					onChange={(patch) => save(patch)}
					onBack={() => setSummary(false)}
					onDone={() => leave("completed")}
				/>
			</Frame>
		);

	return (
		<Frame
			headingId={headingId}
			label={t`Step ${position} of ${total}`}
			progress={{ at: step, total }}
			onSkip={() => leave("skipped")}
			profile={profile}
		>
			{id === "seeking" && (
				<SeekingStep
					key={id}
					profile={profile}
					onNext={(patch) => go(step + 1, patch)}
					onSkip={() => go(step + 1)}
					headingId={headingId}
				/>
			)}
			{id === "roles" && (
				<RolesStep
					key={id}
					profile={profile}
					onNext={(patch) => go(step + 1, patch)}
					onSkip={() => go(step + 1)}
					onBack={() => setStep(step - 1)}
					headingId={headingId}
				/>
			)}
			{id === "level" && (
				<LevelStep
					key={id}
					profile={profile}
					onNext={(patch) => go(step + 1, patch)}
					onSkip={() => go(step + 1)}
					onBack={() => setStep(step - 1)}
					headingId={headingId}
				/>
			)}
			{id === "where" && (
				<WhereStep
					key={id}
					profile={profile}
					onNext={(patch) => go(step + 1, patch)}
					onSkip={() => go(step + 1)}
					onBack={() => setStep(step - 1)}
					headingId={headingId}
				/>
			)}
			{id === "how" && (
				<HowStep
					key={id}
					profile={profile}
					onNext={(patch) => go(step + 1, patch)}
					onSkip={() => go(step + 1)}
					onBack={() => setStep(step - 1)}
					headingId={headingId}
				/>
			)}
			{id === "pay" && (
				<PayStep
					key={id}
					profile={profile}
					onNext={(patch) => go(step + 1, patch)}
					onSkip={() => go(step + 1)}
					onBack={() => setStep(step - 1)}
					headingId={headingId}
				/>
			)}
			{id === "sponsorship" && (
				<SponsorshipStep
					key={id}
					profile={profile}
					onNext={(patch) => go(step + 1, patch)}
					onSkip={() => go(step + 1)}
					onBack={() => setStep(step - 1)}
					headingId={headingId}
				/>
			)}
			{id === "authorization" && (
				<AuthorizationStep
					key={id}
					profile={profile}
					onNext={(patch) => go(step + 1, patch)}
					onSkip={() => go(step + 1)}
					onBack={() => setStep(step - 1)}
					headingId={headingId}
				/>
			)}
			{id === "type" && (
				<TypeStep
					key={id}
					profile={profile}
					onNext={(patch) => go(step + 1, patch)}
					onSkip={() => go(step + 1)}
					onBack={() => setStep(step - 1)}
					headingId={headingId}
				/>
			)}
			{id === "resume" && (
				<ResumeStep key={id} onNext={() => go(step + 1)} onBack={() => setStep(step - 1)} headingId={headingId} />
			)}
		</Frame>
	);
}

// ---- Frame ----

type FrameProps = {
	headingId: string;
	label: string;
	progress?: { at: number; total: number };
	onSkip: (() => void) | undefined;
	/** When given, the answers so far are shown beside the question (below it on a phone). */
	profile?: CareerProfileData;
	children: ReactNode;
};

/** The ten questions in four named sections, so progress says where the person is, not only how far. */
const PHASES = [
	{ label: () => t`The role`, steps: ["seeking", "roles", "level"] },
	{ label: () => t`Place and style`, steps: ["where", "how"] },
	{ label: () => t`Terms`, steps: ["pay", "sponsorship", "authorization", "type"] },
	{ label: () => t`Documents`, steps: ["resume"] },
] as const satisfies readonly { label: () => string; steps: readonly SetupStepId[] }[];

function Progress({ at }: { at: number }) {
	const current = SETUP_STEPS[at] ?? "seeking";
	const phase = PHASES.findIndex((entry) => (entry.steps as readonly string[]).includes(current));
	return (
		<ol aria-label={t`Setup sections`} className="flex w-full gap-1.5">
			{PHASES.map((entry, index) => {
				const within = (entry.steps as readonly string[]).indexOf(current);
				const fill = index < phase ? 100 : index === phase ? ((within + 1) / entry.steps.length) * 100 : 0;
				return (
					<li
						key={index}
						aria-current={index === phase ? "step" : undefined}
						className="grid min-w-0 gap-1.5"
						style={{ flex: entry.steps.length }}
					>
						<span aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-sunken">
							<span
								className="block h-full rounded-full bg-accent transition-[width] duration-(--d2)"
								style={{ width: `${fill}%` }}
							/>
						</span>
						<span
							className={cn(
								"truncate text-[12px]/[16px]",
								index === phase ? "font-semibold text-ink max-sm:block" : "text-ink-3 max-sm:hidden",
							)}
						>
							{entry.label()}
						</span>
					</li>
				);
			})}
		</ol>
	);
}

/** What has been answered so far, drawn from the same rows as the final summary. Skipped questions are left out, not guessed. */
function AnswersSoFar({ profile }: { profile: CareerProfileData }) {
	const rows = useSummaryRows(profile).filter((row) => row.set);
	return (
		<>
			<h2 className="t-label">
				<Trans>Your search so far</Trans>
			</h2>
			{rows.length === 0 ? (
				<p className="text-[13px]/[18px] text-ink-3">
					<Trans>Nothing yet. Each answer appears here as you give it.</Trans>
				</p>
			) : (
				<dl className="grid gap-2.5">
					{rows.map((row) => (
						<div key={row.label} className="grid gap-0.5">
							<dt className="text-[12px]/[16px] text-ink-3">{row.label}</dt>
							<dd className="text-sm/5 [overflow-wrap:anywhere] text-ink">{row.value}</dd>
						</div>
					))}
				</dl>
			)}
			<p className="text-[12px]/[16px] text-ink-3">
				<Trans>Skipped questions stay unknown. Nothing is guessed from your resume, device or location.</Trans>
			</p>
		</>
	);
}

function Frame({ headingId, label, progress, onSkip, profile, children }: FrameProps) {
	return (
		<main
			aria-labelledby={headingId}
			className={cn(
				"mx-auto grid min-h-full w-full gap-8 px-4 pt-8 pb-28 sm:pt-14 sm:pb-16",
				profile ? "max-w-[960px] lg:grid-cols-[minmax(0,600px)_minmax(0,1fr)] lg:gap-14" : "max-w-[640px]",
			)}
		>
			<div className="flex min-w-0 flex-col gap-6">
				<div className="flex flex-col gap-3">
					<div className="flex items-center justify-between gap-3">
						<p className="text-[13px]/[18px] font-medium text-ink-3">{label}</p>
						{onSkip && (
							<Button variant="ghost" onClick={onSkip}>
								<Trans>Skip setup for now</Trans>
							</Button>
						)}
					</div>
					{progress && <Progress at={progress.at} />}
				</div>
				{profile && (
					<details className="rounded-lg border border-line bg-surface px-3.5 py-2.5 lg:hidden">
						<summary className="cursor-pointer text-sm font-medium text-ink-2">
							<Trans>Your search so far</Trans>
						</summary>
						<div className="mt-3 grid gap-3">
							<AnswersSoFar profile={profile} />
						</div>
					</details>
				)}
				{children}
			</div>
			{profile && (
				<aside aria-label={t`Your search so far`} className="hidden lg:block">
					<div className="sticky top-14 grid gap-3 rounded-xl border border-line bg-surface p-5">
						<AnswersSoFar profile={profile} />
					</div>
				</aside>
			)}
		</main>
	);
}

type StepProps = {
	profile: CareerProfileData;
	headingId: string;
	onNext: (patch: Partial<CareerProfileData>) => void;
	onSkip: () => void;
	onBack?: () => void;
};

function Question({
	headingId,
	title,
	why,
	children,
}: {
	headingId: string;
	title: string;
	why: string;
	children: ReactNode;
}) {
	return (
		<section className="flex flex-col gap-5">
			<div className="flex flex-col gap-2">
				<h1 id={headingId} className="font-display text-[28px]/[34px] text-ink sm:text-[34px]/[40px]">
					{title}
				</h1>
				<p className="text-sm/6 text-ink-2">{why}</p>
			</div>
			{children}
		</section>
	);
}

function Footer({
	onBack,
	onSkip,
	onNext,
	nextLabel,
	disabled,
}: {
	onBack?: (() => void) | undefined;
	onSkip?: () => void;
	onNext: () => void;
	nextLabel?: string;
	disabled?: boolean;
}) {
	return (
		<div className="flex flex-wrap items-center gap-2 pt-2 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-20 max-sm:border-t max-sm:border-line max-sm:bg-bg max-sm:px-4 max-sm:pt-3 max-sm:pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
			<Button onClick={onNext} disabled={disabled}>
				{nextLabel ?? t`Continue`}
			</Button>
			{onSkip && (
				<Button variant="ghost" onClick={onSkip}>
					<Trans>Skip this question</Trans>
				</Button>
			)}
			{onBack && (
				<Button variant="ghost" onClick={onBack} className="ms-auto">
					<Trans>Back</Trans>
				</Button>
			)}
		</div>
	);
}

// ---- Controls ----

type Option<T extends string> = { value: T; label: string; hint?: string };

function ChoiceGroup<T extends string>({
	legend,
	options,
	value,
	onChange,
}: {
	legend: string;
	options: readonly Option<T>[];
	value: T | undefined;
	onChange: (next: T) => void;
}) {
	const name = useId();
	return (
		<fieldset className="grid gap-2">
			<legend className="sr-only">{legend}</legend>
			{options.map((option) => (
				<label
					key={option.value}
					className="flex cursor-pointer items-start gap-3 rounded-xl border border-control-border bg-raised px-4 py-3.5 transition-[border-color,box-shadow,background-color] duration-quick hover:border-line-2 has-checked:border-accent has-checked:bg-accent-soft/40 has-checked:shadow-[0_0_0_3px_var(--accent-soft)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
				>
					<input
						type="radio"
						name={name}
						value={option.value}
						checked={value === option.value}
						onChange={() => onChange(option.value)}
						className="mt-1 size-4 accent-[var(--accent)]"
					/>
					<span className="flex flex-col">
						<span className="text-sm/5 font-medium text-ink">{option.label}</span>
						{option.hint && <span className="text-[13px]/[18px] text-ink-3">{option.hint}</span>}
					</span>
				</label>
			))}
		</fieldset>
	);
}

function MultiChoice<T extends string>({
	legend,
	options,
	value,
	onChange,
}: {
	legend: string;
	options: readonly Option<T>[];
	value: readonly T[];
	onChange: (next: T[]) => void;
}) {
	return (
		<fieldset className="grid gap-2">
			<legend className="sr-only">{legend}</legend>
			{options.map((option) => (
				<label
					key={option.value}
					className="flex cursor-pointer items-start gap-3 rounded-xl border border-control-border bg-raised px-4 py-3.5 transition-[border-color,box-shadow,background-color] duration-quick hover:border-line-2 has-checked:border-accent has-checked:bg-accent-soft/40 has-checked:shadow-[0_0_0_3px_var(--accent-soft)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
				>
					<input
						type="checkbox"
						checked={value.includes(option.value)}
						onChange={(event) =>
							onChange(
								event.target.checked ? [...value, option.value] : value.filter((entry) => entry !== option.value),
							)
						}
						className="mt-1 size-4 accent-[var(--accent)]"
					/>
					<span className="flex flex-col">
						<span className="text-sm/5 font-medium text-ink">{option.label}</span>
						{option.hint && <span className="text-[13px]/[18px] text-ink-3">{option.hint}</span>}
					</span>
				</label>
			))}
		</fieldset>
	);
}

/** A list the user types into: Enter or a comma adds an entry; each entry has a remove button. */
export function ListField({
	label,
	value,
	onChange,
	placeholder,
	max = 20,
}: {
	label: string;
	value: readonly string[];
	onChange: (next: string[]) => void;
	placeholder: string;
	max?: number;
}) {
	const id = useId();
	const [draft, setDraft] = useState("");
	const commit = () => {
		if (!draft.trim()) return;
		onChange(addToList(value, draft, max));
		setDraft("");
	};
	return (
		<div className="grid gap-1.5">
			<label htmlFor={id} className="text-[13px]/[18px] font-medium text-ink-2">
				{label}
			</label>
			{value.length > 0 && (
				<ul className="flex flex-wrap gap-1.5">
					{value.map((entry) => (
						<li
							key={entry}
							className="flex h-7 items-center gap-1.5 rounded-sm bg-sunken ps-2.5 pe-1.5 text-[13px]/[18px] font-medium text-ink"
						>
							{entry}
							<button
								type="button"
								aria-label={t`Remove ${entry}`}
								onClick={() => onChange(value.filter((other) => other !== entry))}
								className="touch-target relative flex size-4 items-center justify-center rounded-xs text-ink-3 hover:text-ink"
							>
								<Icon name="x" size={12} />
							</button>
						</li>
					))}
				</ul>
			)}
			<div className="flex gap-2">
				<Input
					id={id}
					value={draft}
					placeholder={placeholder}
					onChange={(event) => {
						const next = event.target.value;
						if (next.endsWith(",")) {
							onChange(addToList(value, next.slice(0, -1), max));
							setDraft("");
						} else setDraft(next);
					}}
					onKeyDown={(event) => {
						if (event.key === "Enter") {
							event.preventDefault();
							commit();
						}
					}}
					onBlur={commit}
				/>
				<Button variant="ghost" onClick={commit} disabled={!draft.trim() || value.length >= max}>
					<Trans>Add</Trans>
				</Button>
			</div>
		</div>
	);
}

// ---- Steps ----

function SeekingStep({ profile, onNext, onSkip, headingId }: StepProps) {
	const [value, setValue] = useState(profile.seeking);
	return (
		<Question
			headingId={headingId}
			title={t`What are you looking for?`}
			why={t`This sets which listings lol shows you first. You can change it any time.`}
		>
			<ChoiceGroup
				legend={t`What are you looking for?`}
				value={value}
				onChange={setValue}
				options={[
					{ value: "job", label: t`A job` },
					{ value: "internship", label: t`An internship` },
					{ value: "both", label: t`Both` },
				]}
			/>
			<Footer onNext={() => onNext(value ? { seeking: value } : {})} onSkip={onSkip} disabled={!value} />
		</Question>
	);
}

function RolesStep({ profile, onNext, onSkip, onBack, headingId }: StepProps) {
	const [roles, setRoles] = useState<string[]>(profile.targetRoles);
	const [sectors, setSectors] = useState<string[]>(profile.sectors ?? []);
	return (
		<Question
			headingId={headingId}
			title={t`Which roles or fields interest you?`}
			why={t`Use your own words: "data analyst", "UX research", "marketing". lol matches on these, and shows you why.`}
		>
			<ListField label={t`Roles`} value={roles} onChange={setRoles} placeholder={t`e.g. Data analyst`} />
			<ListField
				label={t`Fields or sectors (optional)`}
				value={sectors}
				onChange={setSectors}
				placeholder={t`e.g. Health, Climate, Finance`}
			/>
			<Footer onBack={onBack} onSkip={onSkip} onNext={() => onNext({ targetRoles: roles, sectors })} />
		</Question>
	);
}

function LevelStep({ profile, onNext, onSkip, onBack, headingId }: StepProps) {
	const [value, setValue] = useState(profile.experienceLevel);
	return (
		<Question
			headingId={headingId}
			title={t`Where are you in your career?`}
			why={t`Your own description. lol never works this out from your resume.`}
		>
			<ChoiceGroup
				legend={t`Where are you in your career?`}
				value={value}
				onChange={setValue}
				options={[
					{ value: "student", label: t`Student` },
					{ value: "recent-graduate", label: t`Recent graduate` },
					{ value: "early-career", label: t`Early in my career` },
					{ value: "experienced", label: t`Experienced` },
				]}
			/>
			<Footer
				onBack={onBack}
				onSkip={onSkip}
				onNext={() => onNext(value ? { experienceLevel: value } : {})}
				disabled={!value}
			/>
		</Question>
	);
}

function WhereStep({ profile, onNext, onSkip, onBack, headingId }: StepProps) {
	const [countries, setCountries] = useState<string[] | null | undefined>(profile.searchRegions);
	const [cities, setCities] = useState<string[]>(profile.cities ?? []);
	const [radius, setRadius] = useState(
		profile.radiusKm === null || profile.radiusKm === undefined ? "" : String(profile.radiusKm),
	);
	const radiusId = useId();
	const radiusKm = radius.trim() === "" ? null : Number(radius);
	const radiusInvalid = radiusKm !== null && (!Number.isInteger(radiusKm) || radiusKm < 0 || radiusKm > 500);
	return (
		<Question
			headingId={headingId}
			title={t`Where do you want to work?`}
			why={t`Choose up to three countries. This is separate from where you live now, and lol never guesses it from your device or time zone.`}
		>
			<SearchRegionsField value={countries} onChange={setCountries} />
			<ListField
				label={t`Cities (optional)`}
				value={cities}
				onChange={setCities}
				placeholder={t`e.g. Lisbon`}
				max={10}
			/>
			<div className="grid gap-1.5">
				<label htmlFor={radiusId} className="text-[13px]/[18px] font-medium text-ink-2">
					<Trans>Distance from those cities, in km (optional)</Trans>
				</label>
				<Input
					id={radiusId}
					inputMode="numeric"
					value={radius}
					aria-invalid={radiusInvalid}
					onChange={(event) => setRadius(event.target.value)}
					className="max-w-40"
				/>
				{radiusInvalid && (
					<p className="text-[13px]/[18px] text-danger-text">
						<Trans>Enter a whole number from 0 to 500, or leave it empty.</Trans>
					</p>
				)}
			</div>
			<Footer
				onBack={onBack}
				onSkip={onSkip}
				disabled={radiusInvalid}
				onNext={() =>
					onNext({
						...(countries ? { searchRegions: countries } : {}),
						cities,
						radiusKm: radiusInvalid ? null : radiusKm,
					})
				}
			/>
		</Question>
	);
}

const ARRANGEMENTS: readonly Option<WorkArrangement>[] = [
	{ value: "remote", label: t`Remote` },
	{ value: "hybrid", label: t`Hybrid` },
	{ value: "onsite", label: t`On-site` },
];

function HowStep({ profile, onNext, onSkip, onBack, headingId }: StepProps) {
	const [value, setValue] = useState<WorkArrangement[]>(profile.arrangements ?? []);
	return (
		<Question
			headingId={headingId}
			title={t`How do you want to work?`}
			why={t`Pick any that suit you. If you pick none, lol won't filter by this.`}
		>
			<MultiChoice legend={t`How do you want to work?`} options={ARRANGEMENTS} value={value} onChange={setValue} />
			<Footer onBack={onBack} onSkip={onSkip} onNext={() => onNext({ arrangements: value })} />
		</Question>
	);
}

function PayStep({ profile, onNext, onSkip, onBack, headingId }: StepProps) {
	const minId = useId();
	const maxId = useId();
	const errorId = useId();
	const [min, setMin] = useState(profile.minBase.amount === null ? "" : String(profile.minBase.amount));
	const [max, setMax] = useState(
		profile.maxBase === null || profile.maxBase === undefined ? "" : String(profile.maxBase),
	);
	const [currency, setCurrency] = useState(profile.minBase.currency);
	const [period, setPeriod] = useState(profile.minBase.period);
	const minValue = parsePay(min);
	const maxValue = parsePay(max);
	const invalid = minValue === undefined || maxValue === undefined;
	const order = !invalid && payRangeError(minValue, maxValue) === "order";
	const problem = invalid
		? t`Use plain numbers, like 45000.`
		: order
			? t`The top of the range is below the bottom.`
			: null;
	return (
		<Question
			headingId={headingId}
			title={t`What pay are you hoping for?`}
			why={t`Optional. lol compares this only with pay that a listing actually publishes, in the same currency and period, and never converts currencies.`}
		>
			<div className="grid gap-4 sm:grid-cols-2">
				<div className="grid gap-1.5">
					<label htmlFor={minId} className="text-[13px]/[18px] font-medium text-ink-2">
						<Trans>At least</Trans>
					</label>
					<Input
						id={minId}
						inputMode="decimal"
						value={min}
						aria-invalid={Boolean(problem)}
						aria-describedby={problem ? errorId : undefined}
						onChange={(event) => setMin(event.target.value)}
					/>
				</div>
				<div className="grid gap-1.5">
					<label htmlFor={maxId} className="text-[13px]/[18px] font-medium text-ink-2">
						<Trans>Up to (optional)</Trans>
					</label>
					<Input
						id={maxId}
						inputMode="decimal"
						value={max}
						aria-invalid={Boolean(problem)}
						aria-describedby={problem ? errorId : undefined}
						onChange={(event) => setMax(event.target.value)}
					/>
				</div>
			</div>
			<div className="flex flex-wrap items-end gap-4">
				<div className="grid gap-1.5">
					<span className="text-[13px]/[18px] font-medium text-ink-2">
						<Trans>Currency</Trans>
					</span>
					<CurrencySelect value={currency} onChange={setCurrency} symbol={false} />
				</div>
				<div className="grid gap-1.5">
					<span id={`${minId}-period`} className="text-[13px]/[18px] font-medium text-ink-2">
						<Trans>Per</Trans>
					</span>
					<SegmentedControl
						aria-labelledby={`${minId}-period`}
						value={period}
						onValueChange={(next) => setPeriod(next as typeof period)}
					>
						<SegmentedControlItem value="hour">
							<Trans>Hour</Trans>
						</SegmentedControlItem>
						<SegmentedControlItem value="month">
							<Trans>Month</Trans>
						</SegmentedControlItem>
						<SegmentedControlItem value="year">
							<Trans>Year</Trans>
						</SegmentedControlItem>
					</SegmentedControl>
				</div>
			</div>
			{problem && (
				<p id={errorId} role="alert" className="text-[13px]/[18px] text-danger-text">
					{problem}
				</p>
			)}
			<Footer
				onBack={onBack}
				onSkip={onSkip}
				disabled={Boolean(problem)}
				onNext={() => onNext({ minBase: { amount: minValue ?? null, currency, period }, maxBase: maxValue ?? null })}
			/>
		</Question>
	);
}

function SponsorshipStep({ profile, onNext, onSkip, onBack, headingId }: StepProps) {
	const [value, setValue] = useState(profile.sponsorshipNeed);
	return (
		<Question
			headingId={headingId}
			title={t`Will you need an employer to sponsor your work visa?`}
			why={t`lol uses this to point out what a listing or an official register says about sponsorship. It is evidence to check, not a decision about whether you qualify, and it never changes what you can apply to.`}
		>
			<ChoiceGroup
				legend={t`Will you need an employer to sponsor your work visa?`}
				value={value}
				onChange={setValue}
				options={[
					{ value: "yes", label: t`Yes` },
					{ value: "no", label: t`No` },
					{ value: "unsure", label: t`I'm not sure yet` },
					{ value: "prefer-not-to-say", label: t`I'd rather not say` },
				]}
			/>
			<Footer
				onBack={onBack}
				onSkip={onSkip}
				onNext={() => onNext(value ? { sponsorshipNeed: value } : {})}
				disabled={!value}
			/>
		</Question>
	);
}

function AuthorizationStep({ profile, onNext, onSkip, onBack, headingId }: StepProps) {
	const initial = profile.workAuthorization;
	const [shared, setShared] = useState(initial?.shared ?? false);
	const [country, setCountry] = useState<string[]>(initial?.statements[0] ? [initial.statements[0].country] : []);
	const [text, setText] = useState(initial?.statements[0]?.text ?? "");
	const textId = useId();
	const code = country[0];
	return (
		<Question
			headingId={headingId}
			title={t`Do you want to share your work authorization?`}
			why={t`Optional, and off unless you turn it on. lol never infers it from where you live, your nationality or your resume. What you write here is yours: it is shown back to you and never filled into an application for you.`}
		>
			<label className="flex cursor-pointer items-start gap-3 rounded-lg border border-control-border bg-raised px-4 py-3 has-checked:border-accent">
				<input
					type="checkbox"
					checked={shared}
					onChange={(event) => setShared(event.target.checked)}
					className="mt-1 size-4 accent-[var(--accent)]"
				/>
				<span className="text-sm/5 font-medium text-ink">{t`Yes, I want to write a short statement`}</span>
			</label>
			{shared && (
				<div className="grid gap-4">
					<SearchRegionsField value={country} onChange={(next) => setCountry(next.slice(-1))} />
					<div className="grid gap-1.5">
						<label htmlFor={textId} className="text-[13px]/[18px] font-medium text-ink-2">
							<Trans>In your own words</Trans>
						</label>
						<Textarea
							id={textId}
							value={text}
							maxLength={300}
							rows={3}
							onChange={(event) => setText(event.target.value)}
						/>
					</div>
				</div>
			)}
			<Footer
				onBack={onBack}
				onSkip={onSkip}
				onNext={() =>
					onNext({
						workAuthorization: {
							shared,
							statements: shared && code && text.trim() ? [{ country: code, text: text.trim() }] : [],
						},
					})
				}
			/>
		</Question>
	);
}

const TYPES: readonly Option<EmploymentType>[] = [
	{ value: "full-time", label: t`Full-time` },
	{ value: "part-time", label: t`Part-time` },
	{ value: "contract", label: t`Contract` },
	{ value: "temporary", label: t`Temporary` },
	{ value: "apprenticeship", label: t`Apprenticeship` },
];

function TypeStep({ profile, onNext, onSkip, onBack, headingId }: StepProps) {
	const [types, setTypes] = useState<EmploymentType[]>(profile.employmentTypes ?? []);
	const [start, setStart] = useState(profile.startDate ?? "");
	const [availability, setAvailability] = useState(profile.availability ?? "");
	const startId = useId();
	const availId = useId();
	return (
		<Question
			headingId={headingId}
			title={t`What kind of work, and when?`}
			why={t`Pick any that suit you, and say when you could start. Both are optional.`}
		>
			<MultiChoice legend={t`Employment type`} options={TYPES} value={types} onChange={setTypes} />
			<div className="grid gap-4 sm:grid-cols-2">
				<div className="grid gap-1.5">
					<label htmlFor={startId} className="text-[13px]/[18px] font-medium text-ink-2">
						<Trans>Earliest start</Trans>
					</label>
					<Input id={startId} type="date" value={start} onChange={(event) => setStart(event.target.value)} />
				</div>
				<div className="grid gap-1.5">
					<label htmlFor={availId} className="text-[13px]/[18px] font-medium text-ink-2">
						<Trans>Availability (optional)</Trans>
					</label>
					<Input
						id={availId}
						value={availability}
						maxLength={200}
						placeholder={t`e.g. Summer only`}
						onChange={(event) => setAvailability(event.target.value)}
					/>
				</div>
			</div>
			<Footer
				onBack={onBack}
				onSkip={onSkip}
				onNext={() => onNext({ employmentTypes: types, startDate: start || null, availability: availability.trim() })}
			/>
		</Question>
	);
}

function ResumeStep({ onNext, onBack, headingId }: { onNext: () => void; onBack: () => void; headingId: string }) {
	return (
		<Question
			headingId={headingId}
			title={t`Add your resume`}
			why={t`Optional. lol reads it only to suggest facts you can confirm, one at a time. Nothing from it is saved to your profile unless you accept it, and lol never works out your citizenship, visa status or qualifications from it.`}
		>
			<ul className="grid gap-2">
				<li className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-control-border bg-raised px-4 py-3">
					<span className="text-sm/5 font-medium text-ink">
						<Trans>Upload a resume file</Trans>
					</span>
					<Link
						to="/dashboard/documents/import"
						className="text-[13px]/[18px] font-medium text-accent-text hover:underline"
					>
						<Trans>Choose a file</Trans>
					</Link>
				</li>
				<li className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-control-border bg-raised px-4 py-3">
					<span className="text-sm/5 font-medium text-ink">
						<Trans>I already have a resume here: review facts from it</Trans>
					</span>
					<ResumeFacts />
				</li>
				<li className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-control-border bg-raised px-4 py-3">
					<span className="text-sm/5 font-medium text-ink">
						<Trans>Start a new resume</Trans>
					</span>
					<Link to="/dashboard/documents" className="text-[13px]/[18px] font-medium text-accent-text hover:underline">
						<Trans>Open Documents</Trans>
					</Link>
				</li>
			</ul>
			<Footer onBack={onBack} onNext={onNext} nextLabel={t`Continue without adding one`} />
		</Question>
	);
}

// ---- Summary ----

function useSummaryRows(profile: CareerProfileData): { label: string; value: string; set: boolean }[] {
	const { i18n } = useLingui();
	const unknown = t`Not set`;
	const arrangement: Record<WorkArrangement, string> = { remote: t`Remote`, hybrid: t`Hybrid`, onsite: t`On-site` };
	const rows: { label: string; value: string }[] = [
		{
			label: t`Looking for`,
			value:
				profile.seeking === "job"
					? t`A job`
					: profile.seeking === "internship"
						? t`An internship`
						: profile.seeking === "both"
							? t`A job or an internship`
							: unknown,
		},
		{ label: t`Roles`, value: profile.targetRoles.join(", ") || unknown },
		{
			label: t`Countries`,
			value: (profile.searchRegions ?? []).map((code) => countryName(code, i18n.locale)).join(", ") || unknown,
		},
		{ label: t`Cities`, value: (profile.cities ?? []).join(", ") || unknown },
		{
			label: t`Ways of working`,
			value: (profile.arrangements ?? []).map((entry) => arrangement[entry]).join(", ") || unknown,
		},
		{
			label: t`Pay`,
			value:
				profile.minBase.amount !== null || (profile.maxBase ?? null) !== null
					? `${profile.minBase.amount ?? "…"} – ${profile.maxBase ?? "…"} ${profile.minBase.currency} / ${profile.minBase.period}`
					: unknown,
		},
		{
			label: t`Visa sponsorship`,
			value:
				profile.sponsorshipNeed === undefined
					? unknown
					: profile.sponsorshipNeed === "prefer-not-to-say"
						? t`Prefer not to say`
						: profile.sponsorshipNeed === "unsure"
							? t`Not sure yet`
							: profile.sponsorshipNeed === "yes"
								? t`Needed`
								: t`Not needed`,
		},
		{
			label: t`Work authorization`,
			value: profile.workAuthorization?.shared
				? plural(profile.workAuthorization.statements.length, {
						one: "# statement shared",
						other: "# statements shared",
					})
				: t`Not shared`,
		},
	];
	return rows.map((row) => ({ ...row, set: row.value !== unknown && row.value !== t`Not shared` }));
}

function Summary({
	profile,
	onChange,
	onBack,
	onDone,
}: {
	profile: CareerProfileData;
	onChange: (patch: Partial<CareerProfileData>) => void;
	onBack: () => void;
	onDone: () => void;
}) {
	const rows = useSummaryRows(profile);
	return (
		<section className="flex flex-col gap-5">
			<div className="flex flex-col gap-2">
				<h1 className="font-display text-[28px]/[34px] text-ink sm:text-[34px]/[40px]">
					<Trans>Here is what lol will use</Trans>
				</h1>
				<p className="text-sm/6 text-ink-2">
					<Trans>
						Anything marked "Not set" is treated as unknown, not as "no". You can change all of this from your Profile.
					</Trans>
				</p>
			</div>
			<dl className="grid gap-px overflow-hidden rounded-lg border border-line bg-line">
				{rows.map((row) => (
					<div key={row.label} className="grid gap-1 bg-surface px-4 py-3 sm:grid-cols-[180px_1fr]">
						<dt className="text-[13px]/[18px] text-ink-3">{row.label}</dt>
						<dd className="text-sm/5 text-ink">{row.value}</dd>
					</div>
				))}
			</dl>
			<div className="grid gap-2">
				<p id="unknowns-label" className="text-sm/5 font-medium text-ink">
					<Trans>When a job doesn't say its pay, arrangement or sponsorship…</Trans>
				</p>
				<SegmentedControl
					aria-labelledby="unknowns-label"
					value={profile.unknownsPolicy ?? "include"}
					onValueChange={(next) => onChange({ unknownsPolicy: next as "include" | "exclude" })}
				>
					<SegmentedControlItem value="include">
						<Trans>Still show it</Trans>
					</SegmentedControlItem>
					<SegmentedControlItem value="exclude">
						<Trans>Hide it</Trans>
					</SegmentedControlItem>
				</SegmentedControl>
			</div>
			<div className="flex flex-wrap items-center gap-2 pt-2">
				<Button onClick={onDone}>
					<Trans>Go to Discover</Trans>
				</Button>
				<Button variant="ghost" onClick={onBack} className="ms-auto">
					<Trans>Back</Trans>
				</Button>
			</div>
		</section>
	);
}
