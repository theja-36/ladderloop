import type { CareerStageHint, LinkedInProfile } from "@reactive-resume/resume/linkedin-coach";
import type { TemplateSlots } from "@reactive-resume/resume/linkedin-coach-plans";
import type { LinkedinCoachContext } from "@reactive-resume/schema/linkedin";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { useId, useMemo, useState } from "react";
import { emptyLinkedInProfile, keywordCoverage } from "@reactive-resume/resume/linkedin-coach";
import { hasOpenSlots, marketNotes, templateSlots } from "@reactive-resume/resume/linkedin-coach-plans";
import { MARKET_RESUME_COUNTRIES } from "@reactive-resume/schema/resume/market-profile";
import { Badge } from "@reactive-resume/ui/components/badge";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { countryName } from "@reactive-resume/utils/region";
import { CopyButton } from "./coach-shared";
import { marketNote, sectionName } from "./coach-text";

const stageLabel = (stage: CareerStageHint) =>
	({
		student: t`Student`,
		early: t`Early career`,
		switcher: t`Career switcher`,
		experienced: t`Experienced`,
	})[stage];

export const STAGES: readonly CareerStageHint[] = ["student", "early", "switcher", "experienced"];
export const stageOptions = () => STAGES.map((stage) => ({ value: stage, label: stageLabel(stage) }));

/** A slot the person's resume could not fill stays a visible [placeholder]; nothing is guessed. */
const open = (value: string | undefined, label: string) => (value?.trim() ? value.trim() : `[${label}]`);

function headlineTemplates(stage: CareerStageHint, slots: TemplateSlots): string[] {
	const skills = slots.skills.length > 0 ? slots.skills.join(" · ") : t`[Skill] · [Skill] · [Skill]`;
	const role = open(slots.targetRole, t`Role you want`);
	const study = open(slots.study, t`Degree and subject`);
	const school = open(slots.school, t`School`);
	const position = open(slots.position, t`Your current or last title`);
	const company = open(slots.company, t`Company`);
	if (stage === "student")
		return [
			t`${study} student at ${school} | Interested in ${role} | ${skills}`,
			t`Aspiring ${role} | ${study}, ${school} | ${skills}`,
		];
	const field = open("", t`your field`);
	const known = open("", t`One thing you are known for`);
	if (stage === "switcher")
		return [t`Moving from ${field} into ${role} | ${skills}`, t`${role} | Previously ${position} | ${skills}`];
	if (stage === "early") return [t`${position} at ${company} | ${skills}`, t`${role} | ${skills} | ${known}`];
	return [t`${position} | ${skills} | ${known}`];
}

function aboutTemplates(stage: CareerStageHint, slots: TemplateSlots): string[] {
	const skills = slots.skills.length > 0 ? slots.skills.join(", ") : t`[Skills you use]`;
	const role = open(slots.targetRole, t`Role you want`);
	const study = open(slots.study, t`Degree and subject`);
	const school = open(slots.school, t`School`);
	const position = open(slots.position, t`Your current or last title`);
	const reach = open("", t`How people can contact you`);
	const result = open("", t`What you did and one true result, if you have one`);
	const wanted = open("", t`an internship, placement or first role`);
	const field = open("", t`field`);
	const activity = open("", t`project, course or activity`);
	const previous = open("", t`your previous field`);
	const carries = open("", t`two or three things from your past work that are true and relevant`);
	const learning = open("", t`course, project or tool`);
	const does = open("", t`what you do, for whom`);
	if (stage === "student")
		return [
			[
				t`I'm studying ${study} at ${school} and looking for ${wanted} in ${field}.`,
				t`Recently I ${activity}: ${result}.`,
				t`I work with ${skills}. ${reach}.`,
			].join("\n\n"),
		];
	if (stage === "switcher")
		return [
			[
				t`I'm moving from ${previous} into ${role}.`,
				t`What carries over: ${carries}. For example, ${result}.`,
				t`What I'm learning now: ${learning}. I work with ${skills}. ${reach}.`,
			].join("\n\n"),
		];
	return [
		[
			t`I'm a ${position} who ${does}.`,
			t`Recently: ${result}.`,
			t`I work with ${skills}. I'm looking for ${role}. ${reach}.`,
		].join("\n\n"),
	];
}

function Template({ text, label }: { text: string; label: string }) {
	return (
		<li className="grid gap-2 card p-3">
			<p className="text-sm/6 [overflow-wrap:anywhere] whitespace-pre-wrap text-ink">{text}</p>
			<div className="flex flex-wrap items-center gap-3">
				<CopyButton text={text} label={label} />
				{hasOpenSlots(text) && (
					<span className="text-[12px]/[16px] text-ink-3">
						<Trans>Replace what is in [brackets] with your own details.</Trans>
					</span>
				)}
			</div>
		</li>
	);
}

/** Headline and About starting points for the person's stage, with their own facts where the resume has them. */
export function TemplatesPanel({
	stage,
	resume,
	context,
}: {
	stage: CareerStageHint;
	resume: ResumeData | undefined;
	context: { targetRoles: string[]; locations: string[]; keywords: string[]; stage: CareerStageHint };
}) {
	const slots = useMemo(() => templateSlots(resume, context), [resume, context]);
	const headlines = headlineTemplates(stage, slots);
	const abouts = aboutTemplates(stage, slots);
	return (
		<div className="grid gap-4">
			<p className="max-w-prose text-[13px]/[19px] text-ink-2">
				<Trans>
					Starting points, not finished text. They use your resume where it has the fact and leave a [bracket] where it
					does not. Nothing is invented for you.
				</Trans>
			</p>
			<div className="grid gap-2">
				<h3 className="text-sm font-semibold text-ink">
					<Trans>Headline</Trans>
				</h3>
				<ul className="grid gap-2">
					{headlines.map((text) => (
						<Template key={text} text={text} label={t`Copy this headline template`} />
					))}
				</ul>
			</div>
			<div className="grid gap-2">
				<h3 className="text-sm font-semibold text-ink">
					<Trans>About</Trans>
				</h3>
				<ul className="grid gap-2">
					{abouts.map((text) => (
						<Template key={text} text={text} label={t`Copy this About template`} />
					))}
				</ul>
			</div>
		</div>
	);
}

/** Tone notes for a target country, from the resume markets engine. Conventions, not rules, and not yet reviewed locally. */
export function MarketNotesPanel({ countries }: { countries: string[] }) {
	const id = useId();
	const [chosen, setChosen] = useState("");
	const country = chosen || countries[0] || "";
	const result = marketNotes(country);
	const options = [...new Set([...countries, ...MARKET_RESUME_COUNTRIES])];
	return (
		<div className="grid gap-3">
			<div className="grid max-w-sm gap-1.5">
				<label htmlFor={id} className="text-[13px]/[18px] font-medium text-ink-2">
					<Trans>Country you want to work in</Trans>
				</label>
				<NativeSelect id={id} value={country} onChange={(event) => setChosen(event.target.value)}>
					<option value="">{t`Choose a country`}</option>
					{options.map((code) => (
						<option key={code} value={code}>
							{countryName(code, "en")}
						</option>
					))}
				</NativeSelect>
			</div>
			{!country && (
				<p className="text-sm text-ink-2">
					<Trans>Choose a country to see how profiles and resumes are usually written there.</Trans>
				</p>
			)}
			{country && !result && (
				<p className="text-sm text-ink-2" role="status">
					<Trans>We don't have notes for that country yet. The headline and About templates still apply.</Trans>
				</p>
			)}
			{result && (
				<>
					<ul className="grid gap-2 text-[13px]/[19px] text-ink-2">
						{result.notes.map((note) => (
							<li key={note.code} className="flex gap-2">
								<span aria-hidden="true">•</span>
								<span>{marketNote(note)}</span>
							</li>
						))}
					</ul>
					<p className="text-[12px]/[16px] text-ink-3">
						<Trans>
							These are habits that recruiters and career services describe, not rules. Nobody local has checked them
							yet.
						</Trans>
					</p>
				</>
			)}
		</div>
	);
}

/** Words that appear in the person's own saved postings, and whether their profile and resume already use them. */
export function KeywordsPanel({
	context,
	profile,
	resume,
}: {
	context: LinkedinCoachContext;
	profile: LinkedInProfile | null;
	resume: ResumeData | undefined;
}) {
	const coverage = useMemo(
		() =>
			keywordCoverage(
				profile ?? emptyLinkedInProfile(),
				context.keywords.map((entry) => entry.term),
				resume,
			),
		[context.keywords, profile, resume],
	);
	if (context.keywords.length === 0)
		return (
			<p className="max-w-prose text-sm text-ink-2" role="status">
				<Trans>
					No keywords yet. When you save a job as an application with its posting text, the words your postings share
					show up here.
				</Trans>{" "}
				<Link to="/dashboard/applications" className="font-medium text-accent-text underline underline-offset-2">
					<Trans>Go to applications</Trans>
				</Link>
			</p>
		);
	return (
		<div className="grid gap-3">
			<p className="max-w-prose text-[13px]/[19px] text-ink-2">
				<Trans>
					Read from {context.postings} of your saved postings, most shared first. Use a word only where it is true of
					you. A word that is on your resume is safest to use.
				</Trans>
			</p>
			<ul data-stagger className="grid gap-2 sm:grid-cols-2">
				{coverage.map((entry, index) => (
					<li key={entry.term} className="flex flex-wrap items-center justify-between gap-2 card px-3 py-2">
						<span className="min-w-0 text-sm font-medium [overflow-wrap:anywhere] text-ink">
							{entry.term}{" "}
							<span className="text-[12px] font-normal text-ink-3">
								<Trans>in {context.keywords[index]?.postings ?? 0} postings</Trans>
							</span>
						</span>
						<span className="flex flex-wrap gap-1">
							{profile &&
								(entry.on.length > 0 ? (
									<Badge variant="accent">{entry.on.map((section) => sectionName(section)).join(", ")}</Badge>
								) : (
									<Badge variant="neutral">
										<Trans>Not on your profile</Trans>
									</Badge>
								))}
							{resume && (
								<Badge variant={entry.onResume ? "info" : "outline"}>
									{entry.onResume ? <Trans>On your resume</Trans> : <Trans>Not on your resume</Trans>}
								</Badge>
							)}
						</span>
					</li>
				))}
			</ul>
		</div>
	);
}
