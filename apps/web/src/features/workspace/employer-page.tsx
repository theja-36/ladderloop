import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { Checkbox } from "@reactive-resume/ui/components/checkbox";
import { EmptyState } from "@reactive-resume/ui/components/empty-state";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { toast } from "@reactive-resume/ui/components/toast";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { countryName } from "@reactive-resume/utils/region";
import { calendarDate, instantDate } from "./format";
import { Doodle } from "@/components/art/doodle";
import { Stamp } from "@/components/art/stamp";
import { Columns, Page, PageBody, PageHeader } from "@/components/calm/page";
import { SectionHeading } from "@/components/calm/section-heading";
import { getStageLabel } from "@/features/applications/stages";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { monogram } from "@/features/discover/format";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

type Detail = Awaited<ReturnType<typeof orpc.employers.detail.call>>;

function PrivateNote({ employer }: { employer: Detail }) {
	const { t } = useLingui();
	const [note, setNote] = useState(employer.note);
	const [isStartup, setStartup] = useState(employer.isStartup);
	const save = useMutation({
		...orpc.employers.saveNote.mutationOptions(),
		onSuccess: () => toast.add({ type: "success", description: t`Saved` }),
		onError: (error) => toastError(error, t`Couldn't save your note. Try again.`),
	});
	const changed = note !== employer.note || isStartup !== employer.isStartup;
	return (
		<section aria-labelledby="employer-note" className="grid gap-3 card p-4">
			<h2 id="employer-note" className="t-section-title">
				<Trans>Your private note</Trans>
			</h2>
			<Textarea
				value={note}
				maxLength={4000}
				aria-labelledby="employer-note"
				placeholder={t`What you know, who you spoke to, what to ask`}
				onChange={(event) => setNote(event.target.value)}
			/>
			<label className="flex items-center gap-2 text-[13px]/[18px] text-ink-2">
				<Checkbox checked={isStartup} onCheckedChange={(checked) => setStartup(checked === true)} />
				{t`I'd call this a startup`}
			</label>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<p className="text-[12px]/[16px] text-ink-3">
					<Trans>Only you can see this.</Trans>
				</p>
				<Button
					size="sm"
					disabled={!changed}
					loading={save.isPending}
					onClick={() => save.mutate({ key: employer.key, note, isStartup })}
				>
					<Trans>Save note</Trans>
				</Button>
			</div>
		</section>
	);
}

export function EmployerPage({ employerKey }: { employerKey: string }) {
	const { t, i18n } = useLingui();
	const query = useQuery(orpc.employers.detail.queryOptions({ input: { key: employerKey }, retry: false }));
	const follow = useMutation({
		...orpc.employers.setFollowing.mutationOptions(),
		onError: (error) => toastError(error, t`Couldn't change this. Try again.`),
	});
	const crumb = (
		<Link
			to="/dashboard/discover/employers"
			className="touch-target mb-2 flex w-fit items-center gap-1 text-[13px]/[18px] font-medium text-ink-3 hover:text-ink"
		>
			<Icon name="arrow-left" size={14} />
			<Trans>Employers</Trans>
		</Link>
	);

	if (query.isPending || query.isError)
		return (
			<Page>
				<PageBody>
					{crumb}
					{query.isPending ? (
						<CareerLoading />
					) : (query.error as { code?: string }).code === "NOT_FOUND" ? (
						<EmptyState
							art={<Doodle name="magnifier" width={104} />}
							title={<Trans>No record of this employer</Trans>}
							description={<Trans>{appName} holds no listing, note or application for this name.</Trans>}
						/>
					) : (
						<CareerLoadError onRetry={() => void query.refetch()} />
					)}
				</PageBody>
			</Page>
		);
	const employer = query.data;

	return (
		<Page>
			<PageBody>
				<PageHeader
					crumb={crumb}
					title={
						<span className="flex min-w-0 items-center gap-3.5">
							<Stamp seed={employer.name} size={48} tilt className="art-land">
								{monogram(employer.name)}
							</Stamp>
							<span className="min-w-0 [overflow-wrap:anywhere]">{employer.name}</span>
						</span>
					}
					subtitle={
						<>
							{employer.lastCheckedAt ? (
								t`${employer.sources.join(", ")}, last checked ${instantDate(employer.lastCheckedAt, i18n.locale)}`
							) : (
								<Trans>No open listing is held right now</Trans>
							)}
							{employer.isSample && <Badge className="bg-sample-soft text-sample-text">{t`Sample`}</Badge>}
						</>
					}
					actions={
						<Button
							variant={employer.following ? "secondary" : "primary"}
							loading={follow.isPending}
							aria-pressed={employer.following}
							onClick={() => follow.mutate({ key: employer.key, following: !employer.following })}
						>
							<Icon name={employer.following ? "check" : "plus"} />
							{employer.following ? <Trans>Following</Trans> : <Trans>Follow</Trans>}
						</Button>
					}
				/>
				<div className="mt-6">
					<Columns aside={<PrivateNote key={employer.key} employer={employer} />}>
						<SectionHeading first note={t`${employer.roles.length} held`}>
							<Trans>Open listings</Trans>
						</SectionHeading>
						{employer.roles.length === 0 ? (
							<EmptyState
								variant="compact"
								title={<Trans>Nothing open that {appName} has read. Check the employer's own site.</Trans>}
							/>
						) : (
							<ul data-stagger className="grid divide-y divide-line card">
								{employer.roles.map((role) => (
									<li key={role.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
										<span className="grid min-w-0 flex-1 basis-60 gap-0.5">
											<span className="text-sm font-medium [overflow-wrap:anywhere] text-ink">{role.title}</span>
											<span className="text-[13px]/[18px] text-ink-3">
												{[
													[role.place, role.country && countryName(role.country, i18n.locale)]
														.filter(Boolean)
														.join(", "),
													role.kind === "internship" ? t`Internship` : null,
													role.deadline ? t`Closes ${calendarDate(role.deadline, i18n.locale)}` : null,
													t`${role.source}, checked ${instantDate(role.lastCheckedAt, i18n.locale)}`,
												]
													.filter(Boolean)
													.join(" · ")}
											</span>
										</span>
										<a
											href={role.listingUrl}
											target="_blank"
											rel="noreferrer noopener"
											className="touch-target text-[13px] font-medium text-accent-text hover:underline"
										>
											<Trans>Original listing</Trans>
											<span className="sr-only"> {role.title}</span>
										</a>
									</li>
								))}
							</ul>
						)}

						<SectionHeading>
							<Trans>Your applications here</Trans>
						</SectionHeading>
						{employer.applications.length === 0 ? (
							<EmptyState variant="compact" title={<Trans>None yet.</Trans>} />
						) : (
							<ul data-stagger className="grid divide-y divide-line card">
								{employer.applications.map((application) => (
									<li key={application.id}>
										<Link
											to="/dashboard/applications/$applicationId/{-$tab}"
											params={{ applicationId: application.id, tab: undefined }}
											className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-hover"
										>
											<span className="min-w-0 [overflow-wrap:anywhere] text-ink">{application.role}</span>
											<Badge>{getStageLabel(application.status)}</Badge>
										</Link>
									</li>
								))}
							</ul>
						)}
					</Columns>
				</div>
			</PageBody>
		</Page>
	);
}
