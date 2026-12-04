import type { Check, LinkedInScores, SectionScore } from "@reactive-resume/resume/linkedin-coach";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { checkReason, sectionName } from "./coach-text";
import { Burst } from "@/components/art/burst";

function ScoreBar({ value, label }: { value: number; label: string }) {
	return (
		<div
			role="meter"
			aria-label={label}
			aria-valuemin={0}
			aria-valuemax={100}
			aria-valuenow={value}
			className="h-3 w-full overflow-hidden rounded-full border-[1.5px] border-outline bg-sunken"
		>
			<div
				className={`h-full ${value >= 70 ? "bg-accent" : value >= 40 ? "bg-warn" : "bg-danger"}`}
				style={{ width: `${Math.max(value, 4)}%` }}
			/>
		</div>
	);
}

function Reasons({ checks }: { checks: Check[] }) {
	const fix = checks.filter((check) => !check.ok);
	const good = checks.filter((check) => check.ok);
	return (
		<div className="grid gap-2 pt-2">
			{fix.length > 0 && (
				<ul className="grid gap-1.5" aria-label={t`To look at`}>
					{fix.map((check) => (
						<li key={check.code} className="flex gap-2 text-[13px]/[19px] text-ink">
							<span aria-hidden="true" className="mt-0.5 text-warn-text">
								●
							</span>
							<span>
								<span className="sr-only">
									<Trans>To look at:</Trans>{" "}
								</span>
								{checkReason(check)}
							</span>
						</li>
					))}
				</ul>
			)}
			{good.length > 0 && (
				<ul className="grid gap-1.5" aria-label={t`Already good`}>
					{good.map((check) => (
						<li key={check.code} className="flex gap-2 text-[13px]/[19px] text-ink-3">
							<span aria-hidden="true">✓</span>
							<span>
								<span className="sr-only">
									<Trans>Already good:</Trans>{" "}
								</span>
								{checkReason(check)}
							</span>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}

function SectionCard({ section }: { section: SectionScore }) {
	const name = sectionName(section.section);
	return (
		<li className="card p-4">
			<details>
				<summary className="grid cursor-pointer list-none gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-outline">
					<span className="flex items-baseline justify-between gap-3">
						<span className="font-medium text-ink">{name}</span>
						<span className="t-big-number text-[22px]/[26px]">{section.score}</span>
					</span>
					<ScoreBar value={section.score} label={t`${name} score`} />
					<span className="text-[12px]/[16px] text-ink-3">
						<Trans>Show the reasons</Trans>
					</span>
				</summary>
				<Reasons checks={section.checks} />
				{section.entries && section.entries.length > 0 && (
					<ul className="grid gap-3 pt-3">
						{section.entries.map((entry) => (
							<li key={entry.id} className="grid gap-1.5 border-t border-line pt-3">
								<span className="flex items-baseline justify-between gap-3">
									<span className="min-w-0 text-sm font-medium [overflow-wrap:anywhere] text-ink">{entry.label}</span>
									<span className="font-display text-lg font-bold">{entry.score}</span>
								</span>
								<ScoreBar value={entry.score} label={t`${entry.label} score`} />
								<Reasons checks={entry.checks} />
							</li>
						))}
					</ul>
				)}
			</details>
		</li>
	);
}

/** Section scores with plain reasons. A score is a checklist's share passed, not a rank and not a prediction. */
export function ScoresPanel({ scores }: { scores: LinkedInScores }) {
	return (
		<div className="grid gap-4">
			<div className="flex flex-wrap items-center gap-4 card p-4">
				<Burst size={72}>{scores.overall}</Burst>
				<div className="grid min-w-0 flex-1 gap-1">
					<p className="font-display text-lg font-bold">
						<Trans>{scores.overall} of 100 on the checklist</Trans>
					</p>
					<p className="max-w-prose text-[13px]/[19px] text-ink-2">
						<Trans>
							This counts how many plain checks your profile passes: length, clear wording, figures, words from your
							saved postings and a few settings. It is not how LinkedIn ranks anyone, and it cannot say how many people
							will see your profile or whether it leads to interviews or offers.
						</Trans>
					</p>
				</div>
			</div>
			<ul data-stagger className="grid gap-3 sm:grid-cols-2">
				{scores.sections.map((section) => (
					<SectionCard key={section.section} section={section} />
				))}
			</ul>
			<p className="text-[11px] text-ink-3">
				{scores.rubric.id} v{scores.rubric.version}
			</p>
		</div>
	);
}
