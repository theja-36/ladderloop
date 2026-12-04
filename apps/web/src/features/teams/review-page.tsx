import type { ReviewDetail } from "@reactive-resume/schema/teams";
import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { useTeamLabels } from "./labels";
import { Doodle } from "@/components/art/doodle";
import { Page, PageBody, RootHeader } from "@/components/calm/page";
import { SectionHeading } from "@/components/calm/section-heading";
import { SectionNav } from "@/components/calm/section-nav";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { calendarDate, instantDate } from "@/features/workspace/format";
import { Boundary, Field } from "@/features/workspace/parts";
import { useConfirm } from "@/hooks/use-confirm";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

function useReviewAction() {
	const { t } = useLingui();
	const queryClient = useQueryClient();
	return {
		onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.teams.key() }),
		onError: (error: unknown) => toastError(error, t`Couldn't do that. Try again.`, { allowServerMessage: true }),
	};
}

function Comments({ comments }: { comments: ReviewDetail["comments"] }) {
	const { i18n } = useLingui();
	if (comments.length === 0) return null;
	return (
		<ul className="grid gap-2">
			{comments.map((comment) => (
				<li key={comment.id} className="rounded-2xl rounded-ss-md bg-sunken px-3.5 py-2.5">
					<p className="text-[12px]/[16px] text-ink-3">
						{comment.author} · {instantDate(comment.createdAt.toISOString(), i18n.locale)}
					</p>
					<p className="text-sm/6 [overflow-wrap:anywhere] whitespace-pre-wrap text-ink">{comment.body}</p>
				</li>
			))}
		</ul>
	);
}

function Write({ reviewId, lineKey, label }: { reviewId: string; lineKey: string | null; label: string }) {
	const id = useId();
	const action = useReviewAction();
	const [body, setBody] = useState("");
	const [open, setOpen] = useState(lineKey === null);
	const add = useMutation({
		...orpc.teams.reviews.comment.mutationOptions(),
		onSuccess: async () => {
			setBody("");
			setOpen(lineKey === null);
			await action.onSuccess();
		},
		onError: action.onError,
	});
	if (!open)
		return (
			<Button size="sm" variant="ghost" className="w-fit" aria-label={label} onClick={() => setOpen(true)}>
				<Trans>Comment</Trans>
			</Button>
		);
	return (
		<form
			className="grid gap-2"
			onSubmit={(event) => {
				event.preventDefault();
				add.mutate({ reviewId, lineKey, body });
			}}
		>
			<label htmlFor={id} className="sr-only">
				{label}
			</label>
			<Textarea id={id} value={body} maxLength={2_000} placeholder={label} onChange={(e) => setBody(e.target.value)} />
			<Button
				type="submit"
				size="sm"
				variant="secondary"
				className="w-fit"
				disabled={!body.trim()}
				loading={add.isPending}
			>
				<Trans>Add comment</Trans>
			</Button>
		</form>
	);
}

/** What this person may do now. The server decides; these are the buttons it allows. */
function Actions({ review }: { review: ReviewDetail }) {
	const { t } = useLingui();
	const action = useReviewAction();
	const confirmAction = useConfirm();
	const assign = useMutation({ ...orpc.teams.reviews.assign.mutationOptions(), ...action });
	const submit = useMutation({ ...orpc.teams.reviews.submit.mutationOptions(), ...action });
	const decide = useMutation({ ...orpc.teams.reviews.decide.mutationOptions(), ...action });
	const close = useMutation({ ...orpc.teams.reviews.close.mutationOptions(), ...action });
	const withdraw = useMutation({ ...orpc.teams.reviews.withdraw.mutationOptions(), ...action });
	const [chosen, setChosen] = useState("");
	const reviewId = review.id;
	const { can } = review;
	if (!can.assign && !can.submit && !can.decide && !can.close && !can.withdraw) return null;

	return (
		<div className="mt-6 grid gap-3">
			{can.assign && (
				<div className="flex flex-wrap items-end gap-3">
					<div className="min-w-0 flex-1 basis-60">
						<Field id="assign-reviewer" label={<Trans>Assign a reviewer</Trans>}>
							<NativeSelect id="assign-reviewer" value={chosen} onChange={(event) => setChosen(event.target.value)}>
								<option value="">{t`Choose a person`}</option>
								{review.reviewers.map((person) => (
									<option key={person.userId} value={person.userId}>
										{person.name}
									</option>
								))}
							</NativeSelect>
						</Field>
					</div>
					<Button
						variant="secondary"
						disabled={!chosen}
						loading={assign.isPending}
						onClick={() => assign.mutate({ reviewId, reviewerId: chosen })}
					>
						<Trans>Assign</Trans>
					</Button>
				</div>
			)}
			<div className="flex flex-wrap gap-2">
				{can.submit && (
					<Button loading={submit.isPending} onClick={() => submit.mutate({ reviewId })}>
						<Trans>Send review</Trans>
					</Button>
				)}
				{can.decide && (
					<>
						<Button loading={decide.isPending} onClick={() => decide.mutate({ reviewId, approve: true })}>
							<Trans>Approve and deliver</Trans>
						</Button>
						<Button variant="secondary" onClick={() => decide.mutate({ reviewId, approve: false })}>
							<Trans>Return to reviewer</Trans>
						</Button>
					</>
				)}
				{can.close && (
					<Button loading={close.isPending} onClick={() => close.mutate({ reviewId })}>
						<Trans>Close review</Trans>
					</Button>
				)}
				{can.withdraw && (
					<Button
						variant="ghost"
						loading={withdraw.isPending}
						onClick={async () => {
							const confirmed = await confirmAction(t`Withdraw this review?`, {
								description: t`The copied text and every comment are deleted. This can't be undone.`,
								confirmText: t`Withdraw`,
								variant: "danger",
							});
							if (confirmed) withdraw.mutate({ reviewId });
						}}
					>
						<Trans>Withdraw</Trans>
					</Button>
				)}
			</div>
		</div>
	);
}

function Body({ review }: { review: ReviewDetail }) {
	const { t, i18n } = useLingui();
	const { states } = useTeamLabels();
	const requester = review.requester;
	const reviewer = review.reviewer;
	const due = calendarDate(review.dueOn, i18n.locale);
	const overall = review.comments.filter((comment) => comment.lineKey === null);

	return (
		<>
			<div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]/[18px] text-ink-3">
				<Badge variant={review.overdue ? "warn" : "neutral"}>{states[review.state]}</Badge>
				<span>
					<Trans>Asked by {requester}</Trans>
				</span>
				{reviewer && (
					<span>
						<Trans>Reviewer: {reviewer}</Trans>
					</span>
				)}
				<span>{review.overdue ? <Trans>Was due {due}</Trans> : <Trans>Due {due}</Trans>}</span>
			</div>
			{review.question && (
				<p className="mt-3 max-w-[68ch] text-sm/6 [overflow-wrap:anywhere] whitespace-pre-wrap text-ink-2">
					{review.question}
				</p>
			)}
			<Actions review={review} />
			{review.state === "withdrawn" ? (
				<p className="mt-6 text-sm text-ink-2">
					<Trans>This review was withdrawn. Its text and comments were deleted.</Trans>
				</p>
			) : review.lines === null ? (
				<Boundary className="mt-6">
					<Trans>
						You can't read the document at this step. It's open to the person who asked, the assigned reviewer, and an
						approving admin while approval is pending.
					</Trans>
				</Boundary>
			) : (
				<>
					{review.mine && (review.state === "assigned" || review.state === "submitted") && (
						<p className="mt-6 text-sm text-ink-2">
							<Trans>Comments appear here once the review is delivered.</Trans>
						</p>
					)}
					<SectionHeading>
						<Trans>Document</Trans>
					</SectionHeading>
					<ul data-stagger className="grid gap-3">
						{review.lines.map((line) => {
							const heading = line.heading;
							return (
								<li key={line.key} className="grid gap-2 card p-4">
									<p className="text-[12px]/[16px] [overflow-wrap:anywhere] text-ink-3">{heading}</p>
									<p className="text-sm/6 [overflow-wrap:anywhere] whitespace-pre-wrap text-ink" dir="auto">
										{line.text}
									</p>
									<Comments comments={review.comments.filter((comment) => comment.lineKey === line.key)} />
									{review.can.comment && (
										<Write reviewId={review.id} lineKey={line.key} label={t`Comment on ${heading}`} />
									)}
								</li>
							);
						})}
					</ul>
					{(overall.length > 0 || review.can.comment) && (
						<>
							<SectionHeading>
								<Trans>Overall</Trans>
							</SectionHeading>
							<div className="grid gap-3">
								<Comments comments={overall} />
								{review.can.comment && <Write reviewId={review.id} lineKey={null} label={t`Overall comment`} />}
							</div>
						</>
					)}
				</>
			)}
		</>
	);
}

export function ReviewPage({ reviewId }: { reviewId: string }) {
	const { t } = useLingui();
	const { kinds } = useTeamLabels();
	const review = useQuery(orpc.teams.reviews.get.queryOptions({ input: { reviewId } }));
	const teamName = review.data?.teamName;

	return (
		<Page>
			<PageBody>
				<SectionNav section="career" />
				<RootHeader
					art={<Doodle name="pencil" width={56} />}
					title={review.data ? review.data.title || kinds[review.data.kind] : t`Review`}
					actions={
						review.data && (
							<Link
								to="/dashboard/career/teams/$teamId"
								params={{ teamId: review.data.teamId }}
								className="text-sm font-medium text-accent-text"
							>
								<Trans>Back to {teamName}</Trans>
							</Link>
						)
					}
				/>
				{review.isPending ? (
					<CareerLoading />
				) : review.isError ? (
					<CareerLoadError onRetry={() => void review.refetch()} />
				) : (
					<Body review={review.data} />
				)}
			</PageBody>
		</Page>
	);
}
