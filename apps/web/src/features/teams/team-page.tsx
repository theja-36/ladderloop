import type { TeamDetail, TeamRole } from "@reactive-resume/schema/teams";
import type { ReactNode } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { canManageTeam, canReview, OPEN_REVIEW_STATES, TEAM_LIMITS } from "@reactive-resume/schema/teams";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { Checkbox } from "@reactive-resume/ui/components/checkbox";
import { EmptyState } from "@reactive-resume/ui/components/empty-state";
import { Input } from "@reactive-resume/ui/components/input";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { toast } from "@reactive-resume/ui/components/toast";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { useTeamLabels } from "./labels";
import { Doodle } from "@/components/art/doodle";
import { Stamp } from "@/components/art/stamp";
import { Page, PageBody, RootHeader } from "@/components/calm/page";
import { SectionHeading } from "@/components/calm/section-heading";
import { SectionNav } from "@/components/calm/section-nav";
import { StageDot } from "@/components/calm/stage-dot";
import { applicationsListQueryOptions } from "@/features/applications/queries";
import { getStageLabel } from "@/features/applications/stages";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { monogram } from "@/features/discover/format";
import { calendarDate, instantDate } from "@/features/workspace/format";
import { Boundary, Field } from "@/features/workspace/parts";
import { useConfirm } from "@/hooks/use-confirm";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

/** Every team change refreshes the team, and says why in the server's words when it is refused. */
/** Up to two initials for a person's round mark. */
const initialsOf = (name: string) =>
	name
		.trim()
		.split(/\s+/)
		.slice(0, 2)
		.map((part) => part.charAt(0).toLocaleUpperCase())
		.join("");

function useTeamAction() {
	const { t } = useLingui();
	const queryClient = useQueryClient();
	return {
		onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.teams.key() }),
		onError: (error: unknown) => toastError(error, t`Couldn't do that. Try again.`, { allowServerMessage: true }),
	};
}

function Reviews({ team }: { team: TeamDetail }) {
	const { t, i18n } = useLingui();
	const { states, kinds } = useTeamLabels();
	const navigate = useNavigate();
	const action = useTeamAction();
	const resumes = useQuery(orpc.resume.list.queryOptions());
	const letters = useQuery(orpc.coverLetters.list.queryOptions({ input: { limit: 100, offset: 0 } }));
	const [document, setDocument] = useState("");
	const [question, setQuestion] = useState("");
	const [days, setDays] = useState("7");
	const [reviewer, setReviewer] = useState("");
	const request = useMutation({
		...orpc.teams.reviews.request.mutationOptions(),
		onSuccess: async ({ reviewId }) => {
			await action.onSuccess();
			void navigate({ to: "/dashboard/career/teams/review/$reviewId", params: { reviewId } });
		},
		onError: action.onError,
	});
	const reviewers = team.members.filter((member) => !member.you && canReview(member.role));
	const open = team.reviews.filter((review) => review.mine && OPEN_REVIEW_STATES.includes(review.state)).length;
	const limit = TEAM_LIMITS.openReviews;
	const period = Number(days);

	return (
		<>
			<SectionHeading
				first
				note={
					<Trans>
						You have {open} of {limit} open
					</Trans>
				}
			>
				<Trans>Reviews</Trans>
			</SectionHeading>
			{team.reviews.length === 0 ? (
				<EmptyState variant="compact" title={t`No reviews you're part of yet.`} />
			) : (
				<ul data-stagger className="grid gap-2">
					{team.reviews.map((review) => {
						const name = review.title || kinds[review.kind];
						const requester = review.requester;
						const assigned = review.reviewer;
						const due = calendarDate(review.dueOn, i18n.locale);
						return (
							<li key={review.id} className="relative grid card-link gap-1 card p-4">
								<div className="flex flex-wrap items-center justify-between gap-2">
									<Link
										to="/dashboard/career/teams/review/$reviewId"
										params={{ reviewId: review.id }}
										className="min-w-0 t-heading [overflow-wrap:anywhere] text-ink after:absolute after:inset-0 after:rounded-xl"
									>
										{name}
									</Link>
									<Badge variant={review.overdue ? "warn" : "neutral"}>{states[review.state]}</Badge>
								</div>
								<p className="text-[13px]/[18px] [overflow-wrap:anywhere] text-ink-3">
									<Trans>Asked by {requester}</Trans>
									{assigned && (
										<>
											{" · "}
											<Trans>Reviewer: {assigned}</Trans>
										</>
									)}
									{" · "}
									{review.overdue ? <Trans>Was due {due}</Trans> : <Trans>Due {due}</Trans>}
								</p>
							</li>
						);
					})}
				</ul>
			)}
			<form
				aria-label={t`Ask for a review`}
				className="mt-3 grid gap-3 card p-4"
				onSubmit={(event) => {
					event.preventDefault();
					const [kind, id] = document.split(":");
					if ((kind !== "resume" && kind !== "letter") || !id) return;
					request.mutate({
						teamId: team.id,
						document: { kind, id },
						question,
						days: period,
						reviewerId: reviewer || null,
					});
				}}
			>
				<h3 className="t-heading text-ink">
					<Trans>Ask for a review</Trans>
				</h3>
				<Field
					id="review-document"
					label={<Trans>Document</Trans>}
					hint={
						<Trans>
							The words are copied now. Email, phone, address, links and photo are left out. Check the text for anything
							else you wouldn't show the reviewer.
						</Trans>
					}
				>
					<NativeSelect
						id="review-document"
						aria-describedby="review-document-hint"
						value={document}
						onChange={(event) => setDocument(event.target.value)}
					>
						<option value="">{t`Choose a document`}</option>
						{(resumes.data ?? []).map((resume) => (
							<option key={resume.id} value={`resume:${resume.id}`}>
								{kinds.resume}: {resume.name}
							</option>
						))}
						{(letters.data?.items ?? []).map((letter) => (
							<option key={letter.id} value={`letter:${letter.id}`}>
								{kinds.letter}: {letter.name}
							</option>
						))}
					</NativeSelect>
				</Field>
				<Field id="review-question" label={<Trans>What should the reviewer look at?</Trans>}>
					<Textarea
						id="review-question"
						value={question}
						maxLength={1_000}
						onChange={(event) => setQuestion(event.target.value)}
					/>
				</Field>
				<div className="grid gap-3 sm:grid-cols-2">
					<Field id="review-days" label={<Trans>Days to reply</Trans>}>
						<Input
							id="review-days"
							type="number"
							min={1}
							max={30}
							value={days}
							onChange={(event) => setDays(event.target.value)}
						/>
					</Field>
					<Field id="review-reviewer" label={<Trans>Reviewer</Trans>}>
						<NativeSelect id="review-reviewer" value={reviewer} onChange={(event) => setReviewer(event.target.value)}>
							<option value="">{t`Let an admin choose`}</option>
							{reviewers.map((member) => (
								<option key={member.userId} value={member.userId}>
									{member.name}
								</option>
							))}
						</NativeSelect>
					</Field>
				</div>
				<p className="text-[12px]/[16px] text-ink-3">
					{team.requireApproval ? (
						<Trans>A second admin reads the review before it reaches a member.</Trans>
					) : (
						<Trans>The review reaches you as soon as the reviewer sends it.</Trans>
					)}{" "}
					<Trans>The due date is a target the team sets, not a guarantee.</Trans>
				</p>
				<Button
					type="submit"
					className="w-fit"
					disabled={!document || !Number.isInteger(period) || period < 1 || period > 30}
					loading={request.isPending}
				>
					<Trans>Ask for review</Trans>
				</Button>
			</form>
		</>
	);
}

function Board({ team }: { team: TeamDetail }) {
	const { t } = useLingui();
	const action = useTeamAction();
	const applications = useQuery({ ...applicationsListQueryOptions(), enabled: team.sharingEnabled });
	const [chosen, setChosen] = useState("");
	const share = useMutation({
		...orpc.teams.share.mutationOptions(),
		...action,
	});
	const shared = new Set(team.board.map((row) => row.applicationId));
	const choices = (applications.data ?? []).filter((application) => !shared.has(application.id));

	return (
		<>
			<SectionHeading>
				<Trans>Shared pipeline</Trans>
			</SectionHeading>
			{!team.sharingEnabled ? (
				<p className="text-sm text-ink-2">
					<Trans>The board is turned off for this team.</Trans>
				</p>
			) : (
				<div className="grid gap-3">
					<p className="text-[13px]/[18px] text-ink-3">
						<Trans>
							Everyone in the team sees the employer, job title and stage of what's here. Notes, salary, contacts and
							documents are never shown.
						</Trans>
					</p>
					{team.board.length === 0 ? (
						<EmptyState variant="compact" title={t`Nothing is on the board.`} />
					) : (
						<ul data-stagger className="grid gap-2">
							{team.board.map((row) => {
								const name = `${row.role} · ${row.company}`;
								return (
									<li key={row.applicationId} className="flex flex-wrap items-center gap-x-3 gap-y-1 card p-3">
										<Stamp seed={row.company} size={32}>
											{monogram(row.company)}
										</Stamp>
										<span className="min-w-0 flex-1 basis-52 text-sm [overflow-wrap:anywhere] text-ink">{name}</span>
										<span className="text-[13px]/[18px] text-ink-3">{row.member}</span>
										<StageDot
											status={row.status}
											className="rounded-full border-[1.5px] border-outline px-2 py-0.5 text-xs font-medium text-ink-2"
										>
											{getStageLabel(row.status)}
										</StageDot>
										{row.you && (
											<Button
												size="sm"
												variant="ghost"
												aria-label={t`Take ${name} off the board`}
												onClick={() =>
													share.mutate({ teamId: team.id, applicationId: row.applicationId, shared: false })
												}
											>
												<Trans>Take off</Trans>
											</Button>
										)}
									</li>
								);
							})}
						</ul>
					)}
					<div className="flex flex-wrap items-end gap-3">
						<div className="min-w-0 flex-1 basis-60">
							<Field id="board-application" label={<Trans>Share one of your applications</Trans>}>
								<NativeSelect id="board-application" value={chosen} onChange={(event) => setChosen(event.target.value)}>
									<option value="">{t`Choose an application`}</option>
									{choices.map((application) => (
										<option key={application.id} value={application.id}>
											{application.role} · {application.company}
										</option>
									))}
								</NativeSelect>
							</Field>
						</div>
						<Button
							variant="secondary"
							disabled={!chosen}
							loading={share.isPending}
							onClick={() => {
								share.mutate({ teamId: team.id, applicationId: chosen, shared: true });
								setChosen("");
							}}
						>
							<Trans>Put on board</Trans>
						</Button>
					</div>
				</div>
			)}
		</>
	);
}

function Resources({ team }: { team: TeamDetail }) {
	const { t } = useLingui();
	const action = useTeamAction();
	const [draft, setDraft] = useState({ title: "", url: "", note: "" });
	const add = useMutation({
		...orpc.teams.addResource.mutationOptions(),
		onSuccess: async () => {
			setDraft({ title: "", url: "", note: "" });
			await action.onSuccess();
		},
		onError: action.onError,
	});
	const remove = useMutation({ ...orpc.teams.removeResource.mutationOptions(), ...action });
	const count = team.resources.length;
	const limit = TEAM_LIMITS.resources;

	return (
		<>
			<SectionHeading
				note={
					<Trans>
						{count} of {limit}
					</Trans>
				}
			>
				<Trans>Resources</Trans>
			</SectionHeading>
			{team.resources.length > 0 && (
				<ul className="mb-3 grid gap-2">
					{team.resources.map((resource) => {
						const title = resource.title;
						return (
							<li key={resource.id} className="grid gap-1 card p-3">
								<div className="flex flex-wrap items-baseline gap-x-3">
									<span className="min-w-0 flex-1 text-sm font-medium [overflow-wrap:anywhere] text-ink">
										{resource.url ? (
											<a href={resource.url} target="_blank" rel="noreferrer noopener" className="text-accent-text">
												{title}
											</a>
										) : (
											title
										)}
									</span>
									<span className="text-[12px]/[16px] text-ink-3">{resource.author}</span>
									{resource.removable && (
										<Button
											size="sm"
											variant="ghost"
											aria-label={t`Remove ${title}`}
											onClick={() => remove.mutate({ teamId: team.id, resourceId: resource.id })}
										>
											<Trans>Remove</Trans>
										</Button>
									)}
								</div>
								{resource.note && (
									<p className="text-[13px]/[19px] [overflow-wrap:anywhere] whitespace-pre-wrap text-ink-2">
										{resource.note}
									</p>
								)}
							</li>
						);
					})}
				</ul>
			)}
			<form
				aria-label={t`Add a resource`}
				className="grid gap-3 card p-4"
				onSubmit={(event) => {
					event.preventDefault();
					add.mutate({ teamId: team.id, ...draft });
				}}
			>
				<div className="grid gap-3 sm:grid-cols-2">
					<Field id="resource-title" label={<Trans>Title</Trans>}>
						<Input
							id="resource-title"
							value={draft.title}
							maxLength={120}
							onChange={(event) => setDraft({ ...draft, title: event.target.value })}
						/>
					</Field>
					<Field id="resource-url" label={<Trans>Link (optional)</Trans>}>
						<Input
							id="resource-url"
							type="url"
							value={draft.url}
							maxLength={500}
							onChange={(event) => setDraft({ ...draft, url: event.target.value })}
						/>
					</Field>
				</div>
				<Field id="resource-note" label={<Trans>Note (optional)</Trans>}>
					<Textarea
						id="resource-note"
						value={draft.note}
						maxLength={2_000}
						onChange={(event) => setDraft({ ...draft, note: event.target.value })}
					/>
				</Field>
				<Button
					type="submit"
					variant="secondary"
					className="w-fit"
					disabled={!draft.title.trim()}
					loading={add.isPending}
				>
					<Trans>Add resource</Trans>
				</Button>
			</form>
		</>
	);
}

function Members({ team }: { team: TeamDetail }) {
	const { t, i18n } = useLingui();
	const { roles } = useTeamLabels();
	const confirmAction = useConfirm();
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const action = useTeamAction();
	const manages = canManageTeam(team.role);
	const owner = team.role === "owner";
	const [email, setEmail] = useState("");
	const [role, setRole] = useState<Exclude<TeamRole, "owner">>("member");
	const [link, setLink] = useState<{ email: string; url: string; expiresAt: Date } | null>(null);
	const invite = useMutation({
		...orpc.teams.invite.mutationOptions(),
		onSuccess: async ({ token, expiresAt }, input) => {
			setLink({ email: input.email, expiresAt, url: `${location.origin}/dashboard/career/teams?invite=${token}` });
			setEmail("");
			await action.onSuccess();
		},
		onError: action.onError,
	});
	const revoke = useMutation({ ...orpc.teams.revokeInvite.mutationOptions(), ...action });
	const changeRole = useMutation({ ...orpc.teams.changeRole.mutationOptions(), ...action });
	const removeMember = useMutation({
		...orpc.teams.removeMember.mutationOptions(),
		onError: action.onError,
	});
	const you = team.members.find((member) => member.you);
	const count = team.members.length;
	const limit = TEAM_LIMITS.members;

	const leave = async () => {
		if (!you) return;
		const confirmed = await confirmAction(t`Leave this team?`, {
			description: t`Your shared applications come off the board, and the reviews you asked for are deleted with their comments.`,
			confirmText: t`Leave team`,
			variant: "danger",
		});
		if (!confirmed) return;
		await removeMember.mutateAsync({ teamId: team.id, userId: you.userId });
		await navigate({ to: "/dashboard/career/teams", search: {} });
		queryClient.removeQueries({ queryKey: orpc.teams.get.queryKey({ input: { teamId: team.id } }) });
		await queryClient.invalidateQueries({ queryKey: orpc.teams.list.key() });
	};

	return (
		<>
			<SectionHeading
				note={
					<Trans>
						{count} of {limit}
					</Trans>
				}
			>
				<Trans>People</Trans>
			</SectionHeading>
			<ul data-stagger className="grid gap-2">
				{team.members.map((member) => {
					const name = member.name;
					const removable = manages && !member.you && member.role !== "owner" && (owner || member.role !== "admin");
					return (
						<li key={member.userId} className="flex flex-wrap items-center gap-x-3 gap-y-2 card p-3">
							<span
								aria-hidden="true"
								className="grid size-9 shrink-0 place-items-center rounded-full border-[1.5px] border-outline bg-sunken font-display text-[13px] font-bold text-ink-2"
							>
								{initialsOf(name)}
							</span>
							<span className="min-w-0 flex-1 basis-40 text-sm [overflow-wrap:anywhere] text-ink">
								{name} {member.you && <Trans>(you)</Trans>}
							</span>
							{owner && !member.you ? (
								<div className="w-36">
									<NativeSelect
										aria-label={t`Role of ${name}`}
										value={member.role}
										onChange={async (event) => {
											const next = event.target.value as TeamRole;
											if (
												next === "owner" &&
												!(await confirmAction(t`Make ${name} the owner?`, {
													description: t`You become an admin. Only the new owner can hand the team back.`,
													confirmText: t`Hand over`,
												}))
											)
												return;
											changeRole.mutate({ teamId: team.id, userId: member.userId, role: next });
										}}
									>
										{(Object.keys(roles) as TeamRole[]).map((value) => (
											<option key={value} value={value}>
												{roles[value]}
											</option>
										))}
									</NativeSelect>
								</div>
							) : (
								<Badge>{roles[member.role]}</Badge>
							)}
							{removable && (
								<Button
									size="sm"
									variant="ghost"
									aria-label={t`Remove ${name} from the team`}
									onClick={async () => {
										if (
											await confirmAction(t`Remove ${name}?`, {
												description: t`Their board entries and the reviews they asked for are deleted.`,
												confirmText: t`Remove`,
												variant: "danger",
											})
										) {
											await removeMember.mutateAsync({ teamId: team.id, userId: member.userId });
											await action.onSuccess();
										}
									}}
								>
									<Trans>Remove</Trans>
								</Button>
							)}
						</li>
					);
				})}
			</ul>

			{manages && (
				<form
					aria-label={t`Invite someone`}
					className="mt-3 grid gap-3 card p-4"
					onSubmit={(event) => {
						event.preventDefault();
						invite.mutate({ teamId: team.id, email, role });
					}}
				>
					<div className="grid gap-3 sm:grid-cols-2">
						<Field id="invite-email" label={<Trans>Their sign-in email</Trans>}>
							<Input id="invite-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
						</Field>
						<Field id="invite-role" label={<Trans>Role</Trans>}>
							<NativeSelect
								id="invite-role"
								value={role}
								onChange={(event) => setRole(event.target.value as Exclude<TeamRole, "owner">)}
							>
								<option value="member">{roles.member}</option>
								<option value="reviewer">{roles.reviewer}</option>
								{owner && <option value="admin">{roles.admin}</option>}
							</NativeSelect>
						</Field>
					</div>
					<Button type="submit" className="w-fit" disabled={!email.trim()} loading={invite.isPending}>
						<Trans>Make invitation link</Trans>
					</Button>
					<p className="text-[12px]/[16px] text-ink-3">
						<Trans>{appName} sends no email. Pass the link on yourself; it works once, for that address only.</Trans>
					</p>
					{link && <InviteLink {...link} />}
					{team.invites.length > 0 && (
						<ul className="grid gap-1 border-t border-line pt-3" aria-label={t`Open invitations`}>
							{team.invites.map((pending) => {
								const address = pending.email;
								const until = instantDate(pending.expiresAt.toISOString(), i18n.locale);
								return (
									<li key={pending.id} className="flex flex-wrap items-center gap-x-3 text-[13px]/[18px]">
										<span className="min-w-0 flex-1 [overflow-wrap:anywhere] text-ink-2">
											{address} · {roles[pending.role]} · <Trans>until {until}</Trans>
										</span>
										<Button
											type="button"
											size="sm"
											variant="ghost"
											aria-label={t`Cancel the invitation for ${address}`}
											onClick={() => revoke.mutate({ teamId: team.id, inviteId: pending.id })}
										>
											<Trans>Cancel</Trans>
										</Button>
									</li>
								);
							})}
						</ul>
					)}
				</form>
			)}
			{!owner && (
				<Button variant="ghost" className="mt-3" onClick={() => void leave()}>
					<Trans>Leave team</Trans>
				</Button>
			)}
		</>
	);
}

function InviteLink({ email, url, expiresAt }: { email: string; url: string; expiresAt: Date }) {
	const { t, i18n } = useLingui();
	const until = instantDate(expiresAt.toISOString(), i18n.locale);
	return (
		<div className="grid gap-1.5 rounded-xl bg-sunken p-3" role="status">
			<p className="text-[13px]/[18px] text-ink-2">
				<Trans>
					Link for {email}, until {until}. It's shown only now.
				</Trans>
			</p>
			<div className="flex flex-wrap gap-2">
				<Input
					readOnly
					aria-label={t`Invitation link`}
					className="min-w-0 flex-1 basis-60"
					value={url}
					onFocus={(event) => event.target.select()}
				/>
				<Button
					type="button"
					variant="secondary"
					onClick={async () => {
						try {
							await navigator.clipboard.writeText(url);
							toast.add({ type: "success", description: t`Link copied.` });
						} catch {
							toast.add({ type: "error", description: t`Couldn't copy. Select the link and copy it.` });
						}
					}}
				>
					<Trans>Copy</Trans>
				</Button>
			</div>
		</div>
	);
}

function Choice({
	id,
	checked,
	onChange,
	children,
}: {
	id: string;
	checked: boolean;
	onChange: (checked: boolean) => void;
	children: ReactNode;
}) {
	return (
		<label htmlFor={id} className="flex items-start gap-3 text-sm/6 text-ink">
			<Checkbox id={id} className="mt-1" checked={checked} onCheckedChange={(value) => onChange(value === true)} />
			<span className="min-w-0">{children}</span>
		</label>
	);
}

function Settings({ team }: { team: TeamDetail }) {
	const { t } = useLingui();
	const confirmAction = useConfirm();
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const action = useTeamAction();
	const [draft, setDraft] = useState({
		name: team.name,
		sharingEnabled: team.sharingEnabled,
		requireApproval: team.requireApproval,
	});
	const save = useMutation({
		...orpc.teams.saveSettings.mutationOptions(),
		onSuccess: async () => {
			await action.onSuccess();
			toast.add({ type: "success", description: t`Settings saved.` });
		},
		onError: action.onError,
	});
	const remove = useMutation({ ...orpc.teams.remove.mutationOptions(), onError: action.onError });
	const name = team.name;

	return (
		<>
			<SectionHeading>
				<Trans>Settings</Trans>
			</SectionHeading>
			<form
				aria-label={t`Team settings`}
				className="grid gap-3 card p-4"
				onSubmit={(event) => {
					event.preventDefault();
					save.mutate({ teamId: team.id, ...draft });
				}}
			>
				<Field id="settings-name" label={<Trans>Team name</Trans>}>
					<Input
						id="settings-name"
						value={draft.name}
						maxLength={80}
						onChange={(event) => setDraft({ ...draft, name: event.target.value })}
					/>
				</Field>
				<Choice
					id="settings-sharing"
					checked={draft.sharingEnabled}
					onChange={(sharingEnabled) => setDraft({ ...draft, sharingEnabled })}
				>
					<Trans>Shared pipeline board. Turning it off removes everything on it.</Trans>
				</Choice>
				<Choice
					id="settings-approval"
					checked={draft.requireApproval}
					onChange={(requireApproval) => setDraft({ ...draft, requireApproval })}
				>
					<Trans>A second admin approves each review before a member receives it.</Trans>
				</Choice>
				<Button type="submit" className="w-fit" disabled={!draft.name.trim()} loading={save.isPending}>
					<Trans>Save settings</Trans>
				</Button>
			</form>
			{team.role === "owner" && (
				<div className="mt-3 grid gap-1">
					<Button
						variant="ghost"
						className="w-fit text-danger-text"
						onClick={async () => {
							const confirmed = await confirmAction(t`Delete ${name}?`, {
								description: t`Its reviews, comments, resources and board are deleted for everyone. People keep their own documents and applications.`,
								confirmText: t`Delete team`,
								variant: "danger",
							});
							if (!confirmed) return;
							await remove.mutateAsync({ teamId: team.id });
							await navigate({ to: "/dashboard/career/teams", search: {} });
							queryClient.removeQueries({ queryKey: orpc.teams.get.queryKey({ input: { teamId: team.id } }) });
							await queryClient.invalidateQueries({ queryKey: orpc.teams.list.key() });
						}}
					>
						<Trans>Delete team</Trans>
					</Button>
					<p className="text-[12px]/[16px] text-ink-3">
						<Trans>Deleting your account also deletes the teams you own. Hand a team over first to keep it.</Trans>
					</p>
				</div>
			)}
		</>
	);
}

function Activity({ team }: { team: TeamDetail }) {
	const { i18n } = useLingui();
	const { actions } = useTeamLabels();
	const manages = canManageTeam(team.role);
	return (
		<details className="mt-8">
			<summary className="cursor-pointer text-sm font-medium text-ink-2">
				{manages ? <Trans>Team activity</Trans> : <Trans>Your activity in this team</Trans>}
			</summary>
			<ul className="mt-2 grid gap-1 text-[13px]/[18px] text-ink-2">
				{team.events.map((event) => (
					<li key={event.id} className="[overflow-wrap:anywhere]">
						{instantDate(event.createdAt.toISOString(), i18n.locale)} · {event.actor} ·{" "}
						{actions[event.action] ?? event.action}
					</li>
				))}
			</ul>
		</details>
	);
}

export function TeamPage({ teamId }: { teamId: string }) {
	const { t } = useLingui();
	const { roles } = useTeamLabels();
	const team = useQuery(orpc.teams.get.queryOptions({ input: { teamId } }));

	return (
		<Page>
			<PageBody>
				<SectionNav section="career" />
				<RootHeader
					art={<Doodle name="note" width={64} />}
					title={team.data?.name ?? t`Team`}
					subtitle={team.data && <Trans>Your role: {roles[team.data.role]}</Trans>}
					actions={
						<Link to="/dashboard/career/teams" className="text-sm font-medium text-accent-text">
							<Trans>All teams</Trans>
						</Link>
					}
				/>
				{team.isPending ? (
					<CareerLoading />
				) : team.isError ? (
					<CareerLoadError onRetry={() => void team.refetch()} />
				) : (
					<>
						<Boundary className="mt-4">
							<Trans>
								Reviewers are people this team invited, not {appName} staff or verified experts. AI use and credits stay
								on each person's own account, and there is no paid team plan to buy.
							</Trans>
						</Boundary>
						<Reviews team={team.data} />
						<Board team={team.data} />
						<Resources team={team.data} />
						<Members team={team.data} />
						{canManageTeam(team.data.role) && <Settings team={team.data} />}
						<Activity team={team.data} />
					</>
				)}
			</PageBody>
		</Page>
	);
}
