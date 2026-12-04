import type { LinkedInProfile } from "@reactive-resume/resume/linkedin-coach";
import type { ConsistencyFix } from "@reactive-resume/resume/linkedin-coach-plans";
import type { ConsistencyFinding, ConsistencyReport, ProfileSource } from "@reactive-resume/resume/profile-consistency";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { consistencyFixes, profileToResumeData } from "@reactive-resume/resume/linkedin-coach-plans";
import { compareResumeWithProfile } from "@reactive-resume/resume/profile-consistency";
import { Badge } from "@reactive-resume/ui/components/badge";
import { DecisionButtons, useDecisions } from "./coach-shared";

const kindLabel = (kind: ConsistencyFinding["kind"]) =>
	({
		differs: t`Differs`,
		"only-on-resume": t`Only on your resume`,
		"only-on-profile": t`Only on your LinkedIn`,
		note: t`Note`,
	})[kind];

const areaLabel = (area: ConsistencyFinding["area"]) =>
	({ name: t`Name`, headline: t`Headline`, experience: t`Experience`, education: t`Education`, skills: t`Skills` })[
		area
	];

function fixLabel(fix: ConsistencyFix) {
	if (fix.direction === "linkedin")
		return fix.action === "add"
			? t`Add it to LinkedIn`
			: fix.action === "check"
				? t`Check it on LinkedIn`
				: t`Change LinkedIn to match the resume`;
	return fix.action === "add" ? t`Add it to the resume` : t`Change the resume to match LinkedIn`;
}

function Finding({
	finding,
	fixes,
	resumeId,
}: {
	finding: ConsistencyFinding;
	fixes: ConsistencyFix[];
	resumeId: string;
}) {
	const { decisions, decide } = useDecisions();
	return (
		<li className="grid gap-3 card p-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<span className="min-w-0 font-medium [overflow-wrap:anywhere] text-ink">{finding.subject}</span>
				<span className="flex gap-1.5">
					<Badge variant="neutral">{areaLabel(finding.area)}</Badge>
					<Badge variant={finding.kind === "differs" ? "info" : "neutral"}>{kindLabel(finding.kind)}</Badge>
				</span>
			</div>
			<dl className="grid gap-2 text-[13px]/[18px] sm:grid-cols-2">
				<div>
					<dt className="text-ink-3">
						<Trans>Your resume says</Trans>
					</dt>
					<dd className="[overflow-wrap:anywhere] text-ink-2">{finding.resume ?? t`Nothing`}</dd>
				</div>
				<div>
					<dt className="text-ink-3">
						<Trans>Your LinkedIn says</Trans>
					</dt>
					<dd className="[overflow-wrap:anywhere] text-ink-2">{finding.profile ?? t`Nothing`}</dd>
				</div>
			</dl>
			<p className="text-[13px]/[18px] text-ink-2">{finding.detail}</p>
			<ul className="grid gap-3 border-t border-line pt-3">
				{fixes.map((fix) => (
					<li key={fix.id} className="grid gap-1.5">
						<p className="text-[13px]/[18px] font-medium text-ink">{fixLabel(fix)}</p>
						{fix.copyText && <p className="text-[13px]/[18px] [overflow-wrap:anywhere] text-ink-2">{fix.copyText}</p>}
						{fix.direction === "resume" && (
							<Link
								to="/builder/$resumeId"
								params={{ resumeId }}
								className="w-fit text-[13px] font-medium text-accent-text underline-offset-2 hover:underline"
							>
								<Trans>Open this resume to change it yourself</Trans>
							</Link>
						)}
						{fix.copyText ? (
							<DecisionButtons
								decision={decisions[fix.id]}
								onDecide={(decision) => decide(fix.id, decision)}
								text={fix.copyText}
								subject={`${fix.subject}: ${fixLabel(fix)}`}
							/>
						) : (
							<DecisionButtons
								decision={decisions[fix.id]}
								onDecide={(decision) => decide(fix.id, decision)}
								text={null}
								subject={`${fix.subject}: ${fixLabel(fix)}`}
								acceptLabel={t`I'll check it`}
							/>
						)}
					</li>
				))}
			</ul>
		</li>
	);
}

/**
 * The resume and the LinkedIn text side by side. A difference is a question for the person: we cannot know which side
 * is right, so each finding offers a fix in either direction, to copy or to do by hand, and applies neither.
 */
export function ConsistencyPanel({
	profile,
	resume,
	resumeId,
	source,
}: {
	profile: LinkedInProfile;
	resume: ResumeData;
	resumeId: string;
	source: ProfileSource;
}) {
	const report: ConsistencyReport = useMemo(
		() => compareResumeWithProfile(resume, profileToResumeData(profile), source),
		[resume, profile, source],
	);
	const fixes = useMemo(() => consistencyFixes(report), [report]);
	return (
		<div className="grid gap-4">
			<p className="text-sm/5 text-ink-2" role="status">
				{report.findings.length === 0 ? (
					<Trans>
						Nothing to flag in what we compared. {report.agreed.experience} experience entries and{" "}
						{report.agreed.education} education entries agree.
					</Trans>
				) : (
					<Trans>
						{report.findings.length} things to look at. {report.agreed.experience} experience entries and{" "}
						{report.agreed.education} education entries agree.
					</Trans>
				)}
			</p>
			{report.findings.length > 0 && (
				<ul data-stagger className="grid gap-3">
					{report.findings.map((finding) => (
						<Finding
							key={finding.id}
							finding={finding}
							fixes={fixes.filter((fix) => fix.findingId === finding.id)}
							resumeId={resumeId}
						/>
					))}
				</ul>
			)}
			{report.notCompared.length > 0 && (
				<div className="grid gap-1">
					<h3 className="text-sm font-semibold text-ink">
						<Trans>Not compared</Trans>
					</h3>
					<ul className="list-disc ps-5 text-[13px]/[18px] text-ink-2">
						{report.notCompared.map((line) => (
							<li key={line}>{line}</li>
						))}
					</ul>
				</div>
			)}
			<div className="grid gap-1">
				<h3 className="text-sm font-semibold text-ink">
					<Trans>What this can't tell you</Trans>
				</h3>
				<ul className="list-disc ps-5 text-[13px]/[18px] text-ink-3">
					{report.limits.map((line) => (
						<li key={line}>{line}</li>
					))}
				</ul>
			</div>
		</div>
	);
}
