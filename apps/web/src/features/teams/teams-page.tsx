import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { EmptyState } from "@reactive-resume/ui/components/empty-state";
import { Input } from "@reactive-resume/ui/components/input";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { useTeamLabels } from "./labels";
import { Doodle } from "@/components/art/doodle";
import { Stamp } from "@/components/art/stamp";
import { Page, PageBody, RootHeader } from "@/components/calm/page";
import { SectionHeading } from "@/components/calm/section-heading";
import { SectionNav } from "@/components/calm/section-nav";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { monogram } from "@/features/discover/format";
import { Boundary, Field } from "@/features/workspace/parts";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

/** An invitation opened from a link. Joining is a button press, never automatic. */
function Invitation({ token }: { token: string }) {
	const { t } = useLingui();
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const accept = useMutation({
		...orpc.teams.accept.mutationOptions(),
		onSuccess: async ({ teamId }) => {
			await queryClient.invalidateQueries({ queryKey: orpc.teams.key() });
			void navigate({ to: "/dashboard/career/teams/$teamId", params: { teamId } });
		},
		onError: (error) => toastError(error, t`Couldn't join. Try again.`, { allowServerMessage: true }),
	});
	return (
		<section
			aria-label={t`Invitation`}
			className="mt-5 grid gap-3 rounded-2xl border-[1.5px] border-outline bg-raised p-5 shadow-e2 sm:grid-cols-[minmax(0,1fr)_auto] sm:p-6 dark:bg-surface"
		>
			<Doodle name="plane" width={88} className="art-land max-sm:hidden sm:col-start-2 sm:row-span-3 sm:self-center" />
			<h2 className="t-heading text-ink sm:col-start-1 sm:row-start-1">
				<Trans>You've been invited to a team</Trans>
			</h2>
			<p className="max-w-[68ch] text-sm/6 text-ink-2 sm:col-start-1">
				<Trans>
					Joining shows your name to the people in it. Your documents and applications stay private until you share one
					or ask for a review.
				</Trans>
			</p>
			<Button className="w-fit sm:col-start-1" loading={accept.isPending} onClick={() => accept.mutate({ token })}>
				<Trans>Join team</Trans>
			</Button>
		</section>
	);
}

export function TeamsPage({ invite }: { invite: string | undefined }) {
	const { t } = useLingui();
	const { roles } = useTeamLabels();
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const teams = useQuery(orpc.teams.list.queryOptions());
	const [name, setName] = useState("");
	const create = useMutation({
		...orpc.teams.create.mutationOptions(),
		onSuccess: async ({ teamId }) => {
			await queryClient.invalidateQueries({ queryKey: orpc.teams.key() });
			void navigate({ to: "/dashboard/career/teams/$teamId", params: { teamId } });
		},
		onError: (error) => toastError(error, t`Couldn't create the team. Try again.`, { allowServerMessage: true }),
	});

	return (
		<Page>
			<PageBody>
				<SectionNav section="career" />
				<RootHeader
					art={<Doodle name="note" width={64} />}
					title={t`Teams`}
					subtitle={t`Shared reviews, resources and pipelines for people you invite.`}
				/>
				<Boundary className="mt-4">
					<Trans>
						{appName} supplies no reviewers or coaches: the only reviewers are people your team invites. There is no
						paid team plan to buy.
					</Trans>
				</Boundary>
				{invite && <Invitation token={invite} />}

				<SectionHeading first>
					<Trans>Your teams</Trans>
				</SectionHeading>
				{teams.isPending ? (
					<CareerLoading />
				) : teams.isError ? (
					<CareerLoadError onRetry={() => void teams.refetch()} />
				) : teams.data.length === 0 ? (
					<EmptyState variant="compact" title={t`You're not in a team yet.`} />
				) : (
					<ul data-stagger className="grid gap-3 sm:grid-cols-2">
						{teams.data.map((team) => {
							const count = team.members;
							return (
								<li key={team.id} className="relative flex card-link items-center gap-3.5 card p-4">
									<Stamp seed={team.name} size={44} tilt>
										{monogram(team.name)}
									</Stamp>
									<span className="grid min-w-0 gap-0.5">
										<Link
											to="/dashboard/career/teams/$teamId"
											params={{ teamId: team.id }}
											className="min-w-0 t-heading [overflow-wrap:anywhere] text-ink after:absolute after:inset-0 after:rounded-xl"
										>
											{team.name}
										</Link>
										<span className="text-[13px]/[18px] text-ink-3">
											{roles[team.role]} · <Trans>{count} in the team</Trans>
										</span>
									</span>
								</li>
							);
						})}
					</ul>
				)}

				<SectionHeading>
					<Trans>Start a team</Trans>
				</SectionHeading>
				<form
					className="flex flex-wrap items-end gap-3 card p-4"
					onSubmit={(event) => {
						event.preventDefault();
						if (name.trim()) create.mutate({ name });
					}}
				>
					<div className="min-w-0 flex-1 basis-60">
						<Field id="team-name" label={<Trans>Team name</Trans>}>
							<Input id="team-name" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />
						</Field>
					</div>
					<Button type="submit" disabled={!name.trim()} loading={create.isPending}>
						<Trans>Create team</Trans>
					</Button>
				</form>
			</PageBody>
		</Page>
	);
}
