import type { AutopilotItem, AutopilotProposal, AutopilotQuestion } from "@reactive-resume/schema/autopilot";
import type { DismissReason } from "@reactive-resume/schema/listings";
import { t } from "@lingui/core/macro";
import { Plural, Trans } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@reactive-resume/ui/components/dialog";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Label } from "@reactive-resume/ui/components/label";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { Skeleton } from "@reactive-resume/ui/components/skeleton";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { cn } from "@reactive-resume/utils/style";
import { hasBlank, isAnswerable, pendingProposals, remainingWork } from "./logic";
import { EmployerRegisterCheck } from "./sponsor-check";
import { useNow } from "@/features/career/shared";
import { listingSignals, PostingSignalList, PostingVerdictBadge } from "@/features/discover/posting-checks";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

const REASONS: DismissReason[] = ["not-my-field", "wrong-level", "wrong-place", "employer", "pay", "other"];
const reasonLabel = (reason: DismissReason) =>
	({
		"not-my-field": t`Not my field`,
		"wrong-level": t`Wrong level`,
		"wrong-place": t`Wrong place`,
		employer: t`Not this employer`,
		pay: t`Pay`,
		other: t`Other`,
	})[reason];

function useInvalidate() {
	const queryClient = useQueryClient();
	return () => queryClient.invalidateQueries({ queryKey: orpc.autopilot.key() });
}

function Block({ title, children, id }: { title: string; children: React.ReactNode; id?: string }) {
	return (
		<section aria-labelledby={id} className="grid gap-2 border-t border-line pt-4">
			<h3 id={id} className="text-sm font-semibold text-ink">
				{title}
			</h3>
			{children}
		</section>
	);
}

function QuestionForm({ item, question }: { item: AutopilotItem; question: AutopilotQuestion }) {
	const invalidate = useInvalidate();
	const [answer, setAnswer] = useState("");
	const resumes = useQuery({ ...orpc.resume.list.queryOptions(), enabled: question.kind === "choose-resume" });
	const save = useMutation({
		...orpc.autopilot.answer.mutationOptions(),
		onSuccess: () => {
			setAnswer("");
			return invalidate();
		},
		onError: (error) => toastError(error, t`Couldn't save your answer. Try again.`, { allowServerMessage: true }),
	});
	const inputId = `answer-${question.id}`;
	return (
		<form
			className="grid gap-2"
			onSubmit={(event) => {
				event.preventDefault();
				if (answer.trim()) save.mutate({ id: item.id, questionId: question.id, answer: answer.trim() });
			}}
		>
			<Label htmlFor={inputId} className="text-sm/5 font-medium">
				{question.text}
			</Label>
			{question.kind === "skill-confirm" ? (
				<div className="flex gap-2" id={inputId}>
					<Button
						type="button"
						size="sm"
						loading={save.isPending}
						onClick={() => save.mutate({ id: item.id, questionId: question.id, answer: "yes" })}
					>
						<Trans>Yes, I have it</Trans>
					</Button>
					<Button
						type="button"
						size="sm"
						variant="secondary"
						disabled={save.isPending}
						onClick={() => save.mutate({ id: item.id, questionId: question.id, answer: "no" })}
					>
						<Trans>No</Trans>
					</Button>
				</div>
			) : question.kind === "choose-resume" ? (
				resumes.isError ? (
					<p role="alert" className="text-[13px]/[18px] text-ink-2">
						<Trans>Couldn't load your resumes.</Trans>{" "}
						<button type="button" className="underline" onClick={() => void resumes.refetch()}>
							<Trans>Try again</Trans>
						</button>
					</p>
				) : (
					<NativeSelect id={inputId} value={answer} onChange={(event) => setAnswer(event.target.value)}>
						<option value="">{resumes.isPending ? t`Loading resumes…` : t`Choose a resume`}</option>
						{resumes.data?.map((resume) => (
							<option key={resume.id} value={resume.id}>
								{resume.name}
							</option>
						))}
					</NativeSelect>
				)
			) : (
				<Textarea
					id={inputId}
					value={answer}
					maxLength={2000}
					rows={3}
					onChange={(event) => setAnswer(event.target.value)}
					placeholder={t`Write it in your own words`}
				/>
			)}
			<div className={cn("flex flex-wrap items-center gap-2", question.kind === "skill-confirm" && "hidden")}>
				<Button type="submit" size="sm" disabled={!answer.trim()} loading={save.isPending}>
					<Trans>Save answer</Trans>
				</Button>
				{question.kind !== "choose-resume" && (
					<span className="text-[13px]/[18px] text-ink-3">
						<Trans>Goes into the draft letter as written. Nothing is invented for you.</Trans>
					</span>
				)}
			</div>
		</form>
	);
}

/** Questions settled elsewhere (your profile, the queue) are shown with a way there, not an answer box. */
function ElsewhereQuestion({ question }: { question: AutopilotQuestion }) {
	return (
		<div className="grid gap-1.5">
			<p className="text-sm/5 text-ink">{question.text}</p>
			{question.kind === "application-profile" ? (
				<Link
					to="/dashboard/settings/profile"
					className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "w-fit")}
				>
					<Trans>Open your application profile</Trans>
				</Link>
			) : (
				<Link
					to="/dashboard/applications/queue"
					className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "w-fit")}
				>
					<Trans>Open the queue</Trans>
				</Link>
			)}
		</div>
	);
}

function ProposalCard({ item, proposal }: { item: AutopilotItem; proposal: AutopilotProposal }) {
	const invalidate = useInvalidate();
	const decide = useMutation({
		...orpc.autopilot.decideProposal.mutationOptions(),
		onSuccess: invalidate,
		onError: (error) => toastError(error, t`Couldn't save that. Try again.`, { allowServerMessage: true }),
	});
	const blank = proposal.kind === "cover-letter" && hasBlank(proposal.body);
	const pending = proposal.status === "pending";
	const decision = (value: "accept" | "reject") =>
		decide.mutate({ id: item.id, proposalId: proposal.id, decision: value });
	return (
		<li className="grid gap-2 rounded-xl border-[1.5px] border-outline bg-surface p-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<span className="text-sm font-medium [overflow-wrap:anywhere] text-ink">{proposal.title}</span>
				<span className="flex flex-wrap items-center gap-1">
					<Badge variant="neutral">
						{proposal.origin === "ai" ? <Trans>Written with AI</Trans> : <Trans>From your saved facts</Trans>}
					</Badge>
					{!pending && (
						<Badge variant={proposal.status === "accepted" ? "accent" : "neutral"}>
							{proposal.status === "accepted" ? <Trans>Accepted</Trans> : <Trans>Rejected</Trans>}
						</Badge>
					)}
				</span>
			</div>
			<p className="max-h-72 overflow-y-auto rounded-lg bg-sunken p-3 text-sm/6 [overflow-wrap:anywhere] whitespace-pre-wrap text-ink">
				{proposal.body}
			</p>
			{proposal.kind === "resume-tailoring" && proposal.resumeId && (
				<p className="text-[13px]/[18px] text-ink-3">
					<Trans>This is a tailored copy of your resume. Its edits still wait for you in the editor, one by one.</Trans>{" "}
					<Link
						to="/builder/$resumeId"
						params={{ resumeId: proposal.resumeId }}
						className="text-accent-text underline-offset-2 hover:underline"
					>
						<Trans>Open the copy</Trans>
					</Link>
				</p>
			)}
			{pending && blank && (
				<p role="note" className="text-[13px]/[18px] text-warn-text">
					<Trans>
						This letter still has a [blank] only you can fill. Answer the question above first; it can't be accepted
						with a blank in it.
					</Trans>
				</p>
			)}
			{pending && (
				<div className="flex flex-wrap items-center gap-2">
					<Button
						size="sm"
						variant="soft"
						disabled={blank}
						loading={decide.isPending && decide.variables?.decision === "accept"}
						onClick={() => decision("accept")}
					>
						<Icon name="check" />
						<Trans>Accept this draft</Trans>
					</Button>
					<Button
						size="sm"
						variant="ghost"
						loading={decide.isPending && decide.variables?.decision === "reject"}
						onClick={() => decision("reject")}
					>
						<Trans>Reject</Trans>
					</Button>
				</div>
			)}
		</li>
	);
}

function DismissDialog({
	item,
	open,
	onOpenChange,
	onDone,
}: {
	item: AutopilotItem;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onDone?: () => void;
}) {
	const invalidate = useInvalidate();
	const [reason, setReason] = useState<DismissReason>("not-my-field");
	const [exclude, setExclude] = useState<"none" | "employer" | "kind">("none");
	const dismiss = useMutation({
		...orpc.autopilot.dismiss.mutationOptions(),
		onSuccess: async () => {
			await invalidate();
			onOpenChange(false);
			onDone?.();
		},
		onError: (error) => toastError(error, t`Couldn't dismiss this. Try again.`),
	});
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent closeLabel={t`Close`} className="sm:max-w-[460px]">
				<DialogHeader>
					<DialogTitle>
						<Trans>Not for me</Trans>
					</DialogTitle>
					<DialogDescription>
						<Trans>
							The application moves to Trash and leaves your inbox. Your reason teaches the next run; nothing is sent to
							anyone.
						</Trans>
					</DialogDescription>
				</DialogHeader>
				<div className="grid gap-3">
					<div className="grid gap-1.5">
						<Label htmlFor={`dismiss-reason-${item.id}`}>
							<Trans>Why?</Trans>
						</Label>
						<NativeSelect
							id={`dismiss-reason-${item.id}`}
							value={reason}
							onChange={(event) => setReason(event.target.value as DismissReason)}
						>
							{REASONS.map((value) => (
								<option key={value} value={value}>
									{reasonLabel(value)}
								</option>
							))}
						</NativeSelect>
					</div>
					<div className="grid gap-1.5">
						<Label htmlFor={`dismiss-exclude-${item.id}`}>
							<Trans>Next time</Trans>
						</Label>
						<NativeSelect
							id={`dismiss-exclude-${item.id}`}
							value={exclude}
							onChange={(event) => setExclude(event.target.value as typeof exclude)}
						>
							<option value="none">{t`Just this one`}</option>
							<option value="employer">{t`Stop preparing for ${item.listing.company}`}</option>
							<option value="kind">{t`Stop preparing this kind of role`}</option>
						</NativeSelect>
					</div>
				</div>
				<DialogFooter>
					<Button variant="ghost" onClick={() => onOpenChange(false)}>
						<Trans>Cancel</Trans>
					</Button>
					<Button
						loading={dismiss.isPending}
						onClick={() => dismiss.mutate({ id: item.id, reason, ...(exclude === "none" ? {} : { exclude }) })}
					>
						<Trans>Move to Trash</Trans>
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

const queueLabel = (state: AutopilotItem["queueState"]) =>
	state === "approved"
		? t`Approved by you, not yet taken`
		: state === "taken"
			? t`Taken: waiting for you to send it`
			: state === "recorded"
				? t`Already recorded as applied`
				: t`Waiting for your review`;

/**
 * One prepared application. Everything here is something to read and decide on. Approval of the packet is not here:
 * it stays on the application queue, one packet at a time, bound to the exact payload you review.
 */
export function ItemDetail({ item, onDismissed }: { item: AutopilotItem; onDismissed?: () => void }) {
	const now = useNow();
	const [dismissOpen, setDismissOpen] = useState(false);
	const listing = useQuery(orpc.discover.get.queryOptions({ input: { id: item.listing.id } }));
	const work = remainingWork(item);
	const pending = pendingProposals(item);
	const open = item.questions.filter((question) => !question.answered);
	const sponsorSentence = item.why.sponsorRegister ?? listing.data?.explanation.sponsorRegister ?? null;
	const signals = listing.data ? listingSignals(listing.data, now) : null;
	return (
		<article className="grid gap-4 card p-4 sm:p-5" aria-label={t`${item.listing.title} at ${item.listing.company}`}>
			<header className="grid gap-1.5">
				<h2 className="font-display text-xl/7 font-bold [overflow-wrap:anywhere] text-ink">{item.listing.title}</h2>
				<p className="text-sm/5 [overflow-wrap:anywhere] text-ink-2">
					{[item.listing.company, item.listing.place].filter(Boolean).join(" · ")}
				</p>
				<div className="flex flex-wrap items-center gap-1.5">
					<Badge variant={item.state === "needs-input" ? "warn" : "accent"}>
						{item.state === "needs-input" ? <Trans>Needs your input</Trans> : <Trans>Ready to review</Trans>}
					</Badge>
					{signals ? (
						<PostingVerdictBadge signals={signals} />
					) : listing.isPending ? (
						<Skeleton className="h-5 w-24 rounded-full" />
					) : null}
					<Badge variant="neutral">{queueLabel(item.queueState)}</Badge>
				</div>
				<a
					href={item.listing.listingUrl}
					target="_blank"
					rel="noopener noreferrer"
					className="inline-flex w-fit items-center gap-1 text-[13px] text-accent-text underline-offset-2 hover:underline"
				>
					<Trans>Open the posting</Trans>
					<Icon name="arrow-square-out" size={14} />
				</a>
			</header>

			<p
				role="note"
				className="rounded-xl border-[1.5px] border-outline bg-sunken px-3.5 py-3 text-[13px]/[19px] text-ink-2"
			>
				<Trans>
					LadderLoop prepares, you send. Nothing here has been sent to {item.listing.company}, and nothing will be until
					you approve the packet and send it yourself on their page.
				</Trans>
			</p>

			<Block title={t`Prepared because`} id={`why-${item.id}`}>
				<p className="text-sm/6 text-ink-2">{item.why.sentence}</p>
				{item.why.gaps.length > 0 && (
					<ul className="grid gap-1 text-sm/5 text-warn-text">
						{item.why.gaps.map((gap) => (
							<li key={gap} className="flex gap-2">
								<Icon name="warning-circle" size={16} className="mt-0.5 shrink-0" />
								<span>{gap}</span>
							</li>
						))}
					</ul>
				)}
				{item.why.unknowns.length > 0 && (
					<p className="text-[13px]/[18px] text-ink-3">
						<Trans>Not stated in the listing: {item.why.unknowns.join(", ")}.</Trans>
					</p>
				)}
				{item.note && <p className="text-[13px]/[18px] text-ink-3">{item.note}</p>}
			</Block>

			{item.scores && (
				<Block title={t`Scores`} id={`scores-${item.id}`}>
					<p className="text-sm/6 text-ink-2">
						<Trans>
							Match {item.scores.match} (was {item.scores.matchBefore}) · format {item.scores.format}, out of 100
						</Trans>
					</p>
					{item.scores.added.length > 0 && (
						<p className="text-[13px]/[18px] text-ink-2">
							<Trans>Added from your confirmed skills: {item.scores.added.join(", ")}.</Trans>
						</p>
					)}
					{item.sent ? (
						<p className="text-[13px]/[18px] text-accent-text">
							<Trans>Sent for you to {item.sent.to}.</Trans>
						</p>
					) : (
						item.notSentBecause && (
							<p className="text-[13px]/[18px] text-ink-3">
								<Trans>Not sent for you: {notSentText(item.notSentBecause)}</Trans>
							</p>
						)
					)}
					<p className="text-[13px]/[18px] text-ink-3">
						<Trans>
							A guide to how well your resume covers the posting and how plainly it reads, not a prediction of any
							employer's decision.
						</Trans>
					</p>
				</Block>
			)}

			{signals && (
				<Block title={t`Fake-job check`} id={`verdict-${item.id}`}>
					<PostingSignalList signals={signals} />
				</Block>
			)}
			{listing.isError && (
				<p role="alert" className="text-[13px]/[18px] text-ink-2">
					<Trans>Couldn't load the posting checks.</Trans>{" "}
					<button type="button" className="underline" onClick={() => void listing.refetch()}>
						<Trans>Try again</Trans>
					</button>
				</p>
			)}

			<Block title={t`Sponsor register`} id={`sponsor-${item.id}`}>
				<EmployerRegisterCheck
					company={item.listing.company}
					country={listing.data?.country ?? null}
					sentence={sponsorSentence}
				/>
				<p className="text-[13px]/[18px] text-ink-3">
					<Trans>
						A register shows that an employer holds a licence. It does not say this role can be sponsored, and it is not
						an immigration decision.
					</Trans>
				</p>
			</Block>

			{open.length > 0 && (
				<Block title={t`Questions for you`} id={`questions-${item.id}`}>
					<div className="grid gap-4">
						{open.map((question) =>
							isAnswerable(question) ? (
								<QuestionForm key={question.id} item={item} question={question} />
							) : (
								<ElsewhereQuestion key={question.id} question={question} />
							),
						)}
					</div>
				</Block>
			)}

			{item.proposals.length > 0 && (
				<Block title={t`Drafts`} id={`drafts-${item.id}`}>
					<p className="text-[13px]/[18px] text-ink-3">
						<Trans>
							Each draft is yours to accept or reject on its own. Accepting only saves it with this application.
						</Trans>
					</p>
					<ul className="grid gap-2.5">
						{item.proposals.map((proposal) => (
							<ProposalCard key={proposal.id} item={item} proposal={proposal} />
						))}
					</ul>
				</Block>
			)}

			<Block title={t`Your packet`} id={`packet-${item.id}`}>
				<p className="text-sm/6 text-ink-2">
					{work.questions === 0 && work.drafts === 0 ? (
						<Trans>The packet is prepared. Review it on the queue and approve it if it is right.</Trans>
					) : (
						<>
							<Trans>Before you approve:</Trans>{" "}
							{work.questions > 0 && (
								<Plural value={work.questions} one="# question to answer" other="# questions to answer" />
							)}
							{work.questions > 0 && work.drafts > 0 && ", "}
							{work.drafts > 0 && <Plural value={work.drafts} one="# draft to decide" other="# drafts to decide" />}.
						</>
					)}
				</p>
				<div className="flex flex-wrap items-center gap-2">
					<Link to="/dashboard/applications/queue" className={buttonVariants({ size: "sm" })}>
						<Trans>Review and approve on the queue</Trans>
					</Link>
					{item.applicationId && (
						<Link
							to="/dashboard/applications/$applicationId/{-$tab}"
							params={{ applicationId: item.applicationId }}
							className={buttonVariants({ variant: "secondary", size: "sm" })}
						>
							<Trans>Open the application</Trans>
						</Link>
					)}
					<Button variant="danger-text" size="sm" onClick={() => setDismissOpen(true)}>
						<Trans>Not for me</Trans>
					</Button>
				</div>
				{pending.length === 0 && item.proposals.length > 0 && (
					<p className="text-[13px]/[18px] text-ink-3">
						<Trans>All drafts are decided.</Trans>
					</p>
				)}
			</Block>

			{item.never.length > 0 && (
				<Block title={t`Autopilot never does these for you`} id={`never-${item.id}`}>
					<ul className="grid list-disc gap-1 ps-5 text-sm/5 text-ink-2">
						{item.never.map((line) => (
							<li key={line}>{line}</li>
						))}
					</ul>
				</Block>
			)}
			<DismissDialog
				item={item}
				open={dismissOpen}
				onOpenChange={setDismissOpen}
				{...(onDismissed ? { onDone: onDismissed } : {})}
			/>
		</article>
	);
}

/** Why autopilot did not send a packet by itself, in words (codes from the server's send step). */
function notSentText(code: string): string {
	const texts: Record<string, string> = {
		off: t`sending by email is off.`,
		paused: t`autopilot is paused.`,
		"no-consent": t`sending by email has not been agreed to.`,
		"mail-not-connected": t`Gmail is not connected.`,
		"not-by-email": t`this employer takes applications on its own page, so you apply there.`,
		"listing-check": t`the posting has warning signs, so it is left for you to check.`,
		scores: t`the match or format score is below what you set.`,
		letter: t`the letter still needs your words.`,
		questions: t`a question needs your answer first.`,
		"no-resume": t`there is no resume to send.`,
		"daily-limit": t`today's limit is reached.`,
		failed: t`sending failed, so nothing was sent.`,
	};
	return texts[code] ?? t`it needs your review.`;
}
