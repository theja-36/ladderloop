import type { SetupStepId } from "./setup";
import type { DoodleName } from "@/components/art/doodle";
import type { EmploymentType, WorkArrangement } from "@reactive-resume/schema/applications/opportunity";
import type { CareerProfileData } from "@reactive-resume/schema/career";
import type { CSSProperties, ReactNode } from "react";
import { plural, t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { Link, useNavigate } from "@tanstack/react-router";
import { useId, useState } from "react";
import { BrandIcon } from "@reactive-resume/ui/components/brand-icon";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Input } from "@reactive-resume/ui/components/input";
import { SegmentedControl, SegmentedControlItem } from "@reactive-resume/ui/components/segmented-control";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { countryName } from "@reactive-resume/utils/region";
import { cn } from "@reactive-resume/utils/style";
import { addToList, parsePay, payRangeError, resumeStep, SETUP_STEPS } from "./setup";
import { Doodle } from "@/components/art/doodle";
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
	// How far the paper plane has flown along the whole route: it sets off at the first question and lands at the last.
	const flown = SETUP_STEPS.length > 1 ? (at / (SETUP_STEPS.length - 1)) * 100 : 100;
	return (
		<div className="relative pt-9">
			{/* The plane rides a full-width layer that slides by a share of its own width, so it moves on `translate`. */}
			<div
				aria-hidden="true"
				className="pointer-events-none absolute inset-x-0 top-0 h-9 [translate:calc(var(--flown)*1%)_0] transition-[translate] duration-(--d3) ease-(--ease) rtl:[translate:calc(var(--flown)*-1%)_0]"
				style={{ "--flown": flown } as CSSProperties}
			>
				<Doodle
					name="plane"
					width={40}
					eager
					motion="bob"
					className="absolute start-0 top-0 -translate-x-1/2 rtl:translate-x-1/2 rtl:-scale-x-100"
				/>
			</div>
			<ol aria-label={t`Setup sections`} className="flex w-full gap-1.5">
				{PHASES.map((entry, index) => {
					const within = (entry.steps as readonly string[]).indexOf(current);
					const fill = index < phase ? 100 : index === phase ? ((within + 1) / entry.steps.length) * 100 : 0;
					return (
						<li
							key={index}
							aria-current={index === phase ? "step" : undefined}
							className="grid min-w-0 gap-2"
							style={{ flex: entry.steps.length }}
						>
							<span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-sunken">
								<span
									className="block h-full rounded-full bg-accent transition-[width] duration-(--d3) ease-(--ease)"
									style={{ width: `${fill}%` }}
								/>
							</span>
							<span
								className={cn(
									"flex min-w-0 items-center gap-1.5 text-[12px]/[16px]",
									index === phase ? "font-semibold text-ink max-sm:flex" : "text-ink-3 max-sm:hidden",
								)}
							>
								{index < phase && <Icon name="check" size={12} className="shrink-0 text-accent-text" />}
								<span className="truncate">{entry.label()}</span>
							</span>
						</li>
					);
				})}
			</ol>
		</div>
	);
}

/** What has been answered so far, drawn from the same rows as the final summary. Skipped questions are left out, not guessed. */
function AnswersSoFar({ profile }: { profile: CareerProfileData }) {
	const rows = useSummaryRows(profile).filter((row) => row.set);
	return (
		<>
			<h2 className="t-section-title">
				<Trans>Your search so far</Trans>
			</h2>
			{rows.length === 0 ? (
				<p className="text-[13px]/[18px] text-ink-3">
					<Trans>Nothing yet. Each answer appears here as you give it.</Trans>
				</p>
			) : (
				<dl data-stagger className="grid gap-2.5">
					{rows.map((row) => (
						<div
							key={row.label}
							className="grid gap-0.5 border-t border-dashed border-line-2 pt-2.5 first:border-0 first:pt-0"
						>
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
				"mx-auto grid min-h-full w-full gap-8 px-4 pt-8 pb-28 sm:pt-12 sm:pb-16",
				profile ? "max-w-[1000px] lg:grid-cols-[minmax(0,600px)_minmax(0,1fr)] lg:gap-14" : "max-w-[640px]",
			)}
		>
			<div className="flex min-w-0 flex-col gap-7">
				<div className="flex flex-col gap-3">
					<div className="flex items-center justify-between gap-3">
						<p className="flex items-center gap-2 text-[13px]/[18px] font-medium text-ink-3">
							<BrandIcon variant="icon" alt="" className="size-5 shrink-0 -rotate-6 rtl:rotate-6" />
							{label}
						</p>
						{onSkip && (
							<Button variant="ghost" onClick={onSkip}>
								<Trans>Skip setup for now</Trans>
							</Button>
						)}
					</div>
					{progress && <Progress at={progress.at} />}
				</div>
				{profile && (
					<details className="group rounded-xl border-[1.5px] border-outline bg-surface px-4 py-3 shadow-card lg:hidden">
						<summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-ink-2 [&::-webkit-details-marker]:hidden">
							<Trans>Your search so far</Trans>
							<Icon
								name="caret-down"
								size={14}
								className="text-ink-3 transition-[rotate] duration-(--d2) group-open:rotate-180"
							/>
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
					{/* A postcard of the answers so far: it fills in as the person talks, stamped in the corner. */}
					<div className="sticky top-14 grid gap-3 card p-6 pt-5">
						<BrandIcon variant="icon" alt="" className="absolute end-5 -top-3 size-10 rotate-6 rtl:-rotate-6" />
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

/** Each question wears its own object from the desk, so the setup reads as a conversation rather than a form. */
const STEP_ART: Record<SetupStepId, DoodleName> = {
	seeking: "note",
	roles: "magnifier",
	level: "curve",
	where: "globe",
	how: "scissors",
	pay: "jar",
	sponsorship: "paperclip",
	authorization: "pencil",
	type: "eraser",
	resume: "plane",
};

function Question({
	headingId,
	step,
	title,
	why,
	children,
}: {
	headingId: string;
	step: SetupStepId;
	title: string;
	why: string;
	children: ReactNode;
}) {
	return (
		<section className="flex flex-col gap-6">
			{/* Each step mounts fresh (keyed by its id), so its question rises in once as the conversation moves on. Only
			    the question moves: a transform on the section would trap the phone's fixed footer while it runs. */}
			<div data-enter className="flex items-start gap-4">
				<div className="flex min-w-0 flex-1 flex-col gap-2">
					<h1
						id={headingId}
						className="font-display text-[28px]/[34px] font-bold tracking-[-0.02em] text-balance text-ink sm:text-[34px]/[40px]"
					>
						{title}
					</h1>
					<p className="max-w-[60ch] text-[15px]/6 text-pretty text-ink-2">{why}</p>
				</div>
				<Doodle
					name={STEP_ART[step]}
					width={84}
					eager
					motion="land"
					className="-mt-2 rotate-3 max-sm:h-auto! max-sm:w-14! rtl:-rotate-3"
				/>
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
		<div className="flex flex-wrap items-center gap-2 border-t border-dashed border-line-2 pt-5 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-20 max-sm:border-solid max-sm:border-line max-sm:bg-bg/95 max-sm:px-4 max-sm:pt-3 max-sm:pb-[calc(0.75rem+env(safe-area-inset-bottom))] max-sm:backdrop-blur-sm">
			<Button onClick={onNext} disabled={disabled}>
				{nextLabel ?? t`Continue`}
				<Icon name="arrow-right" size={16} />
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

/**
 * A warm, selectable card: it lifts a hair under the pointer, and once chosen it takes a coral edge and a faint coral
 * tint. The native input lies over the whole card, invisible, so a click anywhere lands on it and keyboard, screen readers
 * and forms work as before.
 */
const CHOICE_CARD =
	"group relative flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border-[1.5px] border-outline bg-raised px-4 py-3.5 shadow-card transition-[border-color,box-shadow,background-color,translate] duration-(--d2) ease-(--ease) hover:-translate-y-px hover:shadow-e1 active:translate-y-0 has-checked:border-outline has-checked:bg-accent-soft has-checked:shadow-e2 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink motion-reduce:hover:translate-y-0";

function ChoiceText({ option }: { option: { label: string; hint?: string } }) {
	return (
		<span className="flex min-w-0 flex-1 flex-col">
			<span className="text-[15px]/[22px] font-medium text-ink">{option.label}</span>
			{option.hint && <span className="text-[13px]/[18px] text-ink-3">{option.hint}</span>}
		</span>
	);
}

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
		<fieldset data-stagger className="grid gap-2.5 sm:grid-cols-2">
			<legend className="sr-only">{legend}</legend>
			{options.map((option) => (
				<label key={option.value} className={CHOICE_CARD}>
					<input
						type="radio"
						name={name}
						value={option.value}
						checked={value === option.value}
						onChange={() => onChange(option.value)}
						className="peer absolute inset-0 z-10 m-0 cursor-pointer appearance-none rounded-xl opacity-0"
					/>
					<ChoiceText option={option} />
					{/* The radio, drawn: a ring that fills with a coral dot when chosen. */}
					<span
						aria-hidden="true"
						className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-[1.5px] border-control-border bg-raised transition-colors duration-(--d1) peer-checked:border-outline"
					>
						<span className="size-2.5 scale-0 rounded-full bg-accent transition-[scale] duration-(--d2) ease-(--ease-spring) group-has-checked:scale-100" />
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
		<fieldset data-stagger className="grid gap-2.5 sm:grid-cols-2">
			<legend className="sr-only">{legend}</legend>
			{options.map((option) => (
				<label key={option.value} className={CHOICE_CARD}>
					<input
						type="checkbox"
						checked={value.includes(option.value)}
						onChange={(event) =>
							onChange(
								event.target.checked ? [...value, option.value] : value.filter((entry) => entry !== option.value),
							)
						}
						className="peer absolute inset-0 z-10 m-0 cursor-pointer appearance-none rounded-xl opacity-0"
					/>
					<ChoiceText option={option} />
					{/* The checkbox, drawn: a soft square that turns coral with a tick when chosen. */}
					<span
						aria-hidden="true"
						className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-[6px] border-[1.5px] border-control-border bg-raised text-on-accent transition-colors duration-(--d1) peer-checked:border-outline peer-checked:bg-accent"
					>
						<Icon
							name="check"
							size={13}
							className="scale-0 transition-[scale] duration-(--d2) ease-(--ease-spring) group-has-checked:scale-100"
						/>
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
							className="art-land flex h-8 items-center gap-1.5 rounded-full border-[1.5px] border-outline bg-raised ps-3 pe-1.5 text-[13px]/[18px] font-medium text-ink shadow-card"
						>
							{entry}
							<button
								type="button"
								aria-label={t`Remove ${entry}`}
								onClick={() => onChange(value.filter((other) => other !== entry))}
								className="touch-target relative flex size-5 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-hover hover:text-ink"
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
			step="seeking"
			title={t`What are you looking for?`}
			why={t`This sets which listings ${appName} shows you first. You can change it any time.`}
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
			step="roles"
			title={t`Which roles or fields interest you?`}
			why={t`Use your own words: "data analyst", "UX research", "marketing". ${appName} matches on these, and shows you why.`}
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
			step="level"
			title={t`Where are you in your career?`}
			why={t`Your own description. ${appName} never works this out from your resume.`}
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
			step="where"
			title={t`Where do you want to work?`}
			why={t`Choose up to three countries. This is separate from where you live now, and ${appName} never guesses it from your device or time zone.`}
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
			step="how"
			title={t`How do you want to work?`}
			why={t`Pick any that suit you. If you pick none, ${appName} won't filter by this.`}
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
			step="pay"
			title={t`What pay are you hoping for?`}
			why={t`Optional. ${appName} compares this only with pay that a listing actually publishes, in the same currency and period, and never converts currencies.`}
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
			step="sponsorship"
			title={t`Will you need an employer to sponsor your work visa?`}
			why={t`${appName} uses this to point out what a listing or an official register says about sponsorship. It is evidence to check, not a decision about whether you qualify, and it never changes what you can apply to.`}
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
			step="authorization"
			title={t`Do you want to share your work authorization?`}
			why={t`Optional, and off unless you turn it on. ${appName} never infers it from where you live, your nationality or your resume. What you write here is yours: it is shown back to you and never filled into an application for you.`}
		>
			<label className={CHOICE_CARD}>
				<input
					type="checkbox"
					checked={shared}
					onChange={(event) => setShared(event.target.checked)}
					className="peer absolute inset-0 z-10 m-0 cursor-pointer appearance-none rounded-xl opacity-0"
				/>
				<ChoiceText option={{ label: t`Yes, I want to write a short statement` }} />
				<span
					aria-hidden="true"
					className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-[6px] border-[1.5px] border-control-border bg-raised text-on-accent transition-colors duration-(--d1) peer-checked:border-outline peer-checked:bg-accent"
				>
					<Icon
						name="check"
						size={13}
						className="scale-0 transition-[scale] duration-(--d2) ease-(--ease-spring) group-has-checked:scale-100"
					/>
				</span>
			</label>
			{shared && (
				<div data-enter className="grid gap-4">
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
			step="type"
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

const RESUME_ROW =
	"flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border-[1.5px] border-outline bg-raised px-4 py-3.5 shadow-card";

function ResumeRowIcon({ name }: { name: "upload-simple" | "file-text" | "file-plus" }) {
	return (
		<span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-sunken text-ink-2">
			<Icon name={name} size={18} />
		</span>
	);
}

function ResumeStep({ onNext, onBack, headingId }: { onNext: () => void; onBack: () => void; headingId: string }) {
	return (
		<Question
			headingId={headingId}
			step="resume"
			title={t`Add your resume`}
			why={t`Optional. ${appName} reads it only to suggest facts you can confirm, one at a time. Nothing from it is saved to your profile unless you accept it, and ${appName} never works out your citizenship, visa status or qualifications from it.`}
		>
			<ul data-stagger className="grid gap-2.5">
				<li className={RESUME_ROW}>
					<ResumeRowIcon name="upload-simple" />
					<span className="min-w-0 flex-1 text-[15px]/[22px] font-medium text-ink">
						<Trans>Upload a resume file</Trans>
					</span>
					<Link
						to="/dashboard/documents/import"
						className="text-[13px]/[18px] font-medium text-accent-text hover:underline"
					>
						<Trans>Choose a file</Trans>
					</Link>
				</li>
				<li className={RESUME_ROW}>
					<ResumeRowIcon name="file-text" />
					<span className="min-w-0 flex-1 text-[15px]/[22px] font-medium text-ink">
						<Trans>I already have a resume here: review facts from it</Trans>
					</span>
					<ResumeFacts />
				</li>
				<li className={RESUME_ROW}>
					<ResumeRowIcon name="file-plus" />
					<span className="min-w-0 flex-1 text-[15px]/[22px] font-medium text-ink">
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
		<section className="flex flex-col gap-6">
			{/* The calm finish: the plane lands on the postcard and the stamp goes on. No confetti; nothing is won yet. */}
			<div data-enter className="flex flex-col gap-2">
				<div aria-hidden="true" className="relative mb-2 h-24 w-40">
					<Doodle
						name="plane"
						width={104}
						eager
						motion="land"
						className="absolute start-0 top-0 -rotate-6 rtl:-scale-x-100"
					/>
					<BrandIcon
						variant="icon"
						alt=""
						className="art-land absolute end-2 bottom-0 size-14 rotate-6 [animation-delay:240ms] rtl:-rotate-6"
					/>
				</div>
				<h1 className="font-display text-[28px]/[34px] font-bold tracking-[-0.02em] text-balance text-ink sm:text-[34px]/[40px]">
					<Trans>Here is what {appName} will use</Trans>
				</h1>
				<p className="max-w-[60ch] text-[15px]/6 text-pretty text-ink-2">
					<Trans>
						Anything marked "Not set" is treated as unknown, not as "no". You can change all of this from your Profile.
					</Trans>
				</p>
			</div>
			<dl data-stagger className="grid card px-1 py-1">
				{rows.map((row) => (
					<div
						key={row.label}
						className="grid gap-1 border-t border-dashed border-line-2 px-4 py-3 first:border-0 sm:grid-cols-[180px_1fr]"
					>
						<dt className="text-[13px]/[20px] text-ink-3">{row.label}</dt>
						<dd className={cn("text-sm/5", row.set ? "font-medium text-ink" : "text-ink-3")}>{row.value}</dd>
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
			<div className="flex flex-wrap items-center gap-2 border-t border-dashed border-line-2 pt-5">
				<Button onClick={onDone}>
					<Trans>Go to Discover</Trans>
					<Icon name="arrow-right" size={16} />
				</Button>
				<Button variant="ghost" onClick={onBack} className="ms-auto">
					<Trans>Back</Trans>
				</Button>
			</div>
		</section>
	);
}
