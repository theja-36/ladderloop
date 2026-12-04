import type { CareerStageHint, CoachContext, LinkedInProfile } from "@reactive-resume/resume/linkedin-coach";
import type { CoachProposal } from "@reactive-resume/resume/linkedin-coach-plans";
import type { LinkedinRewriteOutput } from "@reactive-resume/schema/linkedin";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useMemo, useState } from "react";
import { entryLabel, resumeTextOf } from "@reactive-resume/resume/linkedin-coach";
import { claimsToCheck, localProposals } from "@reactive-resume/resume/linkedin-coach-plans";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { Input } from "@reactive-resume/ui/components/input";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { DecisionButtons, useDecisions } from "./coach-shared";
import { questionText, sectionName, whyProposal } from "./coach-text";
import { toastError } from "@/libs/error-message";
import { client } from "@/libs/orpc/client";

/**
 * A card and its decision belong to one proposed wording. Proposal ids are positional (or fixed per section for the
 * AI), so the wording is part of the key: a new suggestion in the same place starts fresh instead of showing the old
 * text and decision.
 */
const cardKey = (proposal: CoachProposal) => {
	let hash = 0;
	for (const char of proposal.after) hash = (Math.imul(hash, 31) + (char.codePointAt(0) ?? 0)) | 0;
	return `${proposal.id}:${(hash >>> 0).toString(36)}`;
};

function ProposalCard({
	proposal,
	resumeText,
	profile,
	decision,
	onDecide,
}: {
	proposal: CoachProposal;
	resumeText: string;
	profile: LinkedInProfile;
	decision: ReturnType<typeof useDecisions>["decisions"][string] | undefined;
	onDecide: (decision: "accepted" | "rejected" | null) => void;
}) {
	const id = useId();
	const [text, setText] = useState(proposal.after);
	const name = sectionName(proposal.section);
	// Only experience entries carry their own label (title and employer); the other sections are named once.
	const subject = proposal.section === "experience" && proposal.label ? `${name}, ${proposal.label}` : name;
	// Wording the person changed is checked again against what they gave, the same way as the first draft.
	const unsupported = useMemo(
		() =>
			text === proposal.after
				? proposal.unsupported
				: claimsToCheck(text, {
						source: proposal.before,
						resume: resumeText,
						profile: `${profile.about}\n${profile.headline}`,
					}),
		[text, proposal, resumeText, profile.about, profile.headline],
	);
	return (
		<li className={`grid gap-3 card p-4 ${decision === "rejected" ? "opacity-60" : ""}`}>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h3 className="min-w-0 text-sm font-semibold [overflow-wrap:anywhere] text-ink">{subject}</h3>
				<Badge variant={proposal.source === "ai" ? "info" : "neutral"}>
					{proposal.source === "ai" ? <Trans>Your AI model</Trans> : <Trans>From your resume</Trans>}
				</Badge>
			</div>
			<p className="text-[13px]/[19px] text-ink-2">{whyProposal(proposal.why, proposal.reasonText)}</p>
			{proposal.before.trim() && (
				<details className="text-[13px]/[19px] text-ink-3">
					<summary className="cursor-pointer">
						<Trans>Your text now</Trans>
					</summary>
					<p className="pt-1 [overflow-wrap:anywhere] whitespace-pre-wrap">{proposal.before}</p>
				</details>
			)}
			<div className="grid gap-1.5">
				<label htmlFor={id} className="text-[13px]/[18px] font-medium text-ink-2">
					<Trans>Proposed text (you can edit it)</Trans>
				</label>
				<Textarea id={id} value={text} className="min-h-24" onChange={(event) => setText(event.target.value)} />
			</div>
			{unsupported.length > 0 && (
				<div className="grid gap-1.5 rounded-md border-[1.5px] border-outline bg-warn-soft p-3 text-[13px]/[19px] text-warn-text">
					<p className="font-medium">
						<Trans>Check these before you use it. Nothing you gave us says them:</Trans>
					</p>
					<ul className="flex flex-wrap gap-1.5">
						{unsupported.map((claim) => (
							<li key={`${claim.kind}-${claim.text}`}>
								<Badge variant="warn">{claim.text}</Badge>
							</li>
						))}
					</ul>
					<p>
						<Trans>Keep a claim only if it is true. Delete it otherwise.</Trans>
					</p>
				</div>
			)}
			{proposal.questions.length > 0 && (
				<ul className="grid gap-1 text-[13px]/[19px] text-ink-2">
					{proposal.questions.map((question) => (
						<li key={question.code} className="flex gap-2">
							<span aria-hidden="true">?</span>
							<span>{questionText(question)}</span>
						</li>
					))}
				</ul>
			)}
			<DecisionButtons decision={decision} onDecide={onDecide} text={text} subject={subject} />
		</li>
	);
}

type Target = { value: string; section: CoachProposal["section"]; entryId?: string; label: string };

/**
 * Rewrite proposals the person accepts or rejects one by one. The ones from the resume need no AI and use only what the
 * resume says. Asking the person's own AI model for one more is optional and goes through the account's AI settings.
 */
export function ProposalsPanel({
	profile,
	resume,
	resumeId,
	context,
	stage,
}: {
	profile: LinkedInProfile;
	resume: ResumeData | undefined;
	resumeId: string;
	context: CoachContext;
	stage: CareerStageHint;
}) {
	const selectId = useId();
	const answerId = useId();
	const { decisions, decide } = useDecisions();
	const local = useMemo(() => (resume ? localProposals(profile, resume, context) : []), [profile, resume, context]);
	const resumeText = useMemo(() => (resume ? resumeTextOf(resume) : ""), [resume]);
	const [ai, setAi] = useState<CoachProposal[]>([]);
	const [skipped, setSkipped] = useState<LinkedinRewriteOutput["aiSkipped"]>();
	const [target, setTarget] = useState("headline");
	const [answer, setAnswer] = useState("");

	const targets: Target[] = [
		{ value: "headline", section: "headline", label: t`Headline` },
		{ value: "about", section: "about", label: t`About` },
		...profile.experience.map((entry) => ({
			value: `experience:${entry.id}`,
			section: "experience" as const,
			entryId: entry.id,
			label: entryLabel(entry),
		})),
		{ value: "skills", section: "skills", label: t`Skills` },
	];
	const chosen = targets.find((entry) => entry.value === target) ?? targets[0];

	const ask = useMutation({
		mutationFn: () => {
			if (!chosen) throw new Error("No section");
			return client.linkedin.rewrite({
				profile,
				section: chosen.section,
				...(chosen.entryId ? { entryId: chosen.entryId } : {}),
				...(resumeId ? { resumeId } : {}),
				stage,
				...(answer.trim() ? { answer: answer.trim() } : {}),
				useAi: true,
			});
		},
		onSuccess: (result) => {
			setSkipped(result.aiSkipped);
			const fresh = result.proposals.filter((proposal) => proposal.source === "ai") as CoachProposal[];
			setAi((current) => [...fresh, ...current.filter((proposal) => !fresh.some((next) => next.id === proposal.id))]);
		},
		onError: (error) => toastError(error, t`Couldn't ask your AI model. Your other suggestions are unchanged.`),
	});

	const proposals = [...ai, ...local];
	return (
		<div className="grid gap-4">
			{!resume && (
				<p className="max-w-prose text-sm text-ink-2">
					<Trans>
						Choose a resume above. Suggestions are built only from what your resume says, so there is nothing to build
						from without one.
					</Trans>
				</p>
			)}
			{resume && local.length === 0 && ai.length === 0 && (
				<p className="max-w-prose text-sm text-ink-2" role="status">
					<Trans>
						Your resume has nothing more to offer for the sections you filled in. You can still ask your AI model, or
						work from the templates below.
					</Trans>
				</p>
			)}
			{proposals.length > 0 && (
				<ul data-stagger className="grid gap-3">
					{proposals.map((proposal) => (
						<ProposalCard
							key={cardKey(proposal)}
							proposal={proposal}
							resumeText={resumeText}
							profile={profile}
							decision={decisions[cardKey(proposal)]}
							onDecide={(decision) => decide(cardKey(proposal), decision)}
						/>
					))}
				</ul>
			)}
			<form
				className="grid gap-3 card p-4"
				onSubmit={(event) => {
					event.preventDefault();
					ask.mutate();
				}}
			>
				<h3 className="text-sm font-semibold text-ink">
					<Trans>Ask your AI model for another version</Trans>
				</h3>
				<p className="text-[13px]/[19px] text-ink-3">
					<Trans>
						Optional. It sends the text of that section and the resume you chose to the AI provider you set up. It is
						told to use only what you gave it, and anything it adds is flagged for you to check.
					</Trans>
				</p>
				<div className="grid gap-3 sm:grid-cols-2">
					<div className="grid gap-1.5">
						<label htmlFor={selectId} className="text-[13px]/[18px] font-medium text-ink-2">
							<Trans>Section</Trans>
						</label>
						<NativeSelect id={selectId} value={target} onChange={(event) => setTarget(event.target.value)}>
							{targets.map((entry) => (
								<option key={entry.value} value={entry.value}>
									{entry.label}
								</option>
							))}
						</NativeSelect>
					</div>
					<div className="grid gap-1.5">
						<label htmlFor={answerId} className="text-[13px]/[18px] font-medium text-ink-2">
							<Trans>A true detail to include (optional)</Trans>
						</label>
						<Input
							id={answerId}
							value={answer}
							maxLength={1000}
							onChange={(event) => setAnswer(event.target.value)}
							placeholder={t`For example: cut report time from 6 hours to 2`}
						/>
					</div>
				</div>
				<Button type="submit" variant="secondary" className="w-fit" loading={ask.isPending}>
					<Trans>Ask</Trans>
				</Button>
				{skipped === "no-provider" && (
					<p role="status" className="text-sm text-ink-2">
						<Trans>No AI model is set up, so only suggestions from your resume are shown.</Trans>{" "}
						<Link to="/dashboard/settings/ai" className="font-medium text-accent-text underline underline-offset-2">
							<Trans>Set one up</Trans>
						</Link>
					</p>
				)}
				{skipped === "failed" && (
					<p role="status" className="text-sm text-ink-2">
						<Trans>Your AI model didn't answer. The suggestions from your resume are still here.</Trans>
					</p>
				)}
			</form>
		</div>
	);
}
