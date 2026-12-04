import type { ReadinessOverview } from "@reactive-resume/schema/workspace";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { Checkbox } from "@reactive-resume/ui/components/checkbox";
import { EmptyState } from "@reactive-resume/ui/components/empty-state";
import { Input } from "@reactive-resume/ui/components/input";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { downloadWithAnchor } from "@reactive-resume/utils/file";
import { buildDatesIcs } from "@reactive-resume/utils/ics";
import { cn } from "@reactive-resume/utils/style";
import { calendarDate } from "./format";
import { Boundary } from "./parts";
import { Doodle } from "@/components/art/doodle";
import { Stamp } from "@/components/art/stamp";
import { Page, PageBody, RootHeader } from "@/components/calm/page";
import { SectionHeading } from "@/components/calm/section-heading";
import { SectionNav } from "@/components/calm/section-nav";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { monogram } from "@/features/discover/format";
import { guideCopy } from "@/features/guide/copy";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

function ApplicationLink({ id, children, className }: { id: string; children: React.ReactNode; className?: string }) {
	return (
		<Link
			to="/dashboard/applications/$applicationId/{-$tab}"
			params={{ applicationId: id, tab: undefined }}
			className={cn("underline-offset-2 hover:underline", className)}
		>
			{children}
		</Link>
	);
}

function Gap({ gap }: { gap: ReadinessOverview["gaps"][number] }) {
	const { t } = useLingui();
	const [url, setUrl] = useState("");
	const failed = (error: Error) => toastError(error, t`Couldn't save that. Use a full web address.`);
	const add = useMutation({
		...orpc.readiness.addResource.mutationOptions(),
		onSuccess: () => setUrl(""),
		onError: failed,
	});
	const done = useMutation({ ...orpc.readiness.setResourceDone.mutationOptions(), onError: failed });
	const remove = useMutation({ ...orpc.readiness.deleteResource.mutationOptions(), onError: failed });
	const skill = gap.skill;
	return (
		<li className="grid gap-2.5 card p-4">
			<h3 className="t-heading [overflow-wrap:anywhere] text-ink">{gap.skill}</h3>
			<p className="text-[13px]/[18px] text-ink-3">
				{gap.applications.length === 0 ? (
					<Trans>No current fit check names this. Your links are kept.</Trans>
				) : (
					<>
						<Trans>Marked missing by the fit check for</Trans>{" "}
						{gap.applications.map((application, index) => (
							<span key={application.id}>
								{index > 0 && ", "}
								<ApplicationLink id={application.id} className="font-medium text-accent-text">
									{application.company}
								</ApplicationLink>
							</span>
						))}
					</>
				)}
			</p>
			<div className="grid gap-1 text-[13px]/[19px] text-ink-2">
				<p>
					<Trans>
						To close it: if you've already done this, record it. If not, finish one small task that uses it and write
						down what you did and what changed.
					</Trans>
				</p>
				<p className="flex flex-wrap gap-x-4 gap-y-1 font-medium text-accent-text">
					<Link to="/dashboard/career/knowledge" aria-label={t`Add a fact: ${skill}`}>
						<Trans>Add a fact</Trans>
					</Link>
					<Link to="/dashboard/career/evidence" aria-label={t`Record a project: ${skill}`}>
						<Trans>Record a project</Trans>
					</Link>
					<Link to="/dashboard/career/portfolio" aria-label={t`Show it in a portfolio: ${skill}`}>
						<Trans>Show it in a portfolio</Trans>
					</Link>
				</p>
			</div>
			{gap.resources.length > 0 && (
				<ul className="grid gap-1.5">
					{gap.resources.map((resource) => (
						<li key={resource.id} className="flex items-center gap-2.5 text-sm">
							<Checkbox
								checked={resource.done}
								aria-label={t`Done: ${resource.url}`}
								onCheckedChange={(checked) => done.mutate({ id: resource.id, value: checked === true })}
							/>
							<a
								href={resource.url}
								target="_blank"
								rel="noreferrer noopener"
								className={cn(
									"min-w-0 flex-1 truncate text-accent-text hover:underline",
									resource.done && "text-ink-3 line-through",
								)}
							>
								{resource.url}
							</a>
							<Button
								size="sm"
								variant="ghost"
								aria-label={t`Remove ${resource.url}`}
								onClick={() => remove.mutate({ id: resource.id })}
							>
								<Trans>Remove</Trans>
							</Button>
						</li>
					))}
				</ul>
			)}
			<form
				className="flex flex-wrap gap-2"
				onSubmit={(event) => {
					event.preventDefault();
					add.mutate({ skill: gap.skill, url, note: "" });
				}}
			>
				<Input
					type="url"
					required
					value={url}
					onChange={(event) => setUrl(event.target.value)}
					aria-label={t`A learning link of your own for ${skill}`}
					placeholder={t`Paste a course or guide you trust`}
					className="min-w-0 flex-1 basis-48"
				/>
				<Button type="submit" variant="secondary" loading={add.isPending}>
					<Trans>Keep link</Trans>
				</Button>
			</form>
		</li>
	);
}

export function ReadinessCentrePage() {
	const { t, i18n } = useLingui();
	const [earlyCareerOnly, setEarlyCareerOnly] = useState(false);
	const query = useQuery(orpc.readiness.overview.queryOptions({ input: {} }));
	const data = query.data;
	const dates = data?.deadlines.filter((entry) => !earlyCareerOnly || entry.earlyCareer) ?? [];
	const kindLabel = {
		application: t`Application closes`,
		"saved-listing": t`Saved listing closes`,
		offer: t`Reply to offer`,
		"follow-up": t`Follow up`,
	};
	// A follow-up date that has passed is still listed, so say so.
	const [today] = useState(() => new Date().toLocaleDateString("en-CA"));

	return (
		<Page>
			<PageBody>
				<SectionNav section="applications" />
				<RootHeader
					art={<Doodle name="curve" width={64} />}
					title={<Trans>Readiness</Trans>}
					subtitle={<Trans>What your own records say is left to do. Every line links to where it came from.</Trans>}
				/>
				{query.isPending ? (
					<div className="mt-5">
						<CareerLoading />
					</div>
				) : query.isError || !data ? (
					<div className="mt-5">
						<CareerLoadError onRetry={() => void query.refetch()} />
					</div>
				) : (
					<>
						<SectionHeading note={t`saved, not yet sent`}>
							<Trans>Before you send</Trans>
						</SectionHeading>
						{data.applications.length === 0 ? (
							<EmptyState
								variant="compact"
								title={<Trans>No saved application. Save a role to see what it needs.</Trans>}
							/>
						) : (
							<ul data-stagger className="grid divide-y divide-line card">
								{data.applications.map((application) => {
									const copy = application.top ? guideCopy(application.top, i18n.locale) : null;
									return (
										<li key={application.id} className="flex flex-wrap items-start gap-x-4 gap-y-1.5 px-4 py-3">
											<Stamp seed={application.company} size={32} className="mt-0.5">
												{monogram(application.company)}
											</Stamp>
											<span className="grid min-w-0 flex-1 basis-56 gap-0.5">
												<ApplicationLink
													id={application.id}
													className="text-sm font-medium [overflow-wrap:anywhere] text-ink"
												>
													{`${application.company} · ${application.role}`}
												</ApplicationLink>
												<span className="text-[13px]/[18px] text-ink-3">
													{copy ? copy.title : t`Nothing stood out. Still read it through before you send.`}
												</span>
											</span>
											<span className="flex flex-wrap items-center gap-1.5">
												{application.fix > 0 && (
													<Badge variant="danger">
														<Plural value={application.fix} one="# to fix" other="# to fix" />
													</Badge>
												)}
												{application.check > 0 && (
													<Badge variant="warn">
														<Plural value={application.check} one="# to check" other="# to check" />
													</Badge>
												)}
											</span>
										</li>
									);
								})}
							</ul>
						)}

						<SectionHeading>
							<Trans>Dates and follow-ups</Trans>
						</SectionHeading>
						<label className="mb-2 flex w-fit items-center gap-2 text-[13px]/[18px] text-ink-2">
							<Checkbox checked={earlyCareerOnly} onCheckedChange={(checked) => setEarlyCareerOnly(checked === true)} />
							{t`Graduate, intern and entry-level only (judged by the title)`}
						</label>
						{dates.length > 0 && (
							<Button
								size="sm"
								variant="secondary"
								className="mb-2 w-fit"
								onClick={() => {
									const ics = buildDatesIcs(
										dates.map((entry) => ({
											uid: `${entry.kind}-${entry.id}`,
											title: `${kindLabel[entry.kind]}: ${entry.company} · ${entry.title}`,
											date: entry.date,
										})),
									);
									downloadWithAnchor(new Blob([ics], { type: "text/calendar" }), "job-search-dates.ics");
								}}
							>
								<Trans>Download for your calendar</Trans>
							</Button>
						)}
						{dates.length === 0 ? (
							<EmptyState
								variant="compact"
								title={<Trans>No stated date ahead. Many postings give none, so check each one.</Trans>}
							/>
						) : (
							<ol data-stagger className="grid divide-y divide-line card">
								{dates.map((entry) => (
									<li
										key={`${entry.kind}-${entry.id}`}
										className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3"
									>
										<time
											dateTime={entry.date}
											className="w-28 shrink-0 font-display text-[15px]/5 font-bold tracking-[-0.01em] text-ink tabular-nums"
										>
											{calendarDate(entry.date, i18n.locale)}
										</time>
										<span className="min-w-0 flex-1 basis-52 text-sm [overflow-wrap:anywhere] text-ink">
											{entry.kind === "saved-listing" ? (
												`${entry.company} · ${entry.title}`
											) : entry.kind === "follow-up" ? (
												<Link
													to="/dashboard/career/outreach"
													className="font-medium text-accent-text"
												>{`${entry.title} · ${entry.company}`}</Link>
											) : (
												<ApplicationLink id={entry.id}>{`${entry.company} · ${entry.title}`}</ApplicationLink>
											)}
										</span>
										<span className="text-[12px]/[16px] text-ink-3">
											{kindLabel[entry.kind]}
											{entry.kind === "follow-up" && entry.date < today && (
												<Badge variant="warn" className="ms-2">
													<Trans>Overdue</Trans>
												</Badge>
											)}
										</span>
									</li>
								))}
							</ol>
						)}

						<SectionHeading>
							<Trans>Skill gaps</Trans>
						</SectionHeading>
						<Boundary className="mb-3">
							<Trans>
								These come from your saved fit checks. {appName} suggests no courses and checks no links: keep the ones
								you choose yourself.
							</Trans>
						</Boundary>
						{data.gaps.length === 0 ? (
							<EmptyState
								variant="compact"
								title={<Trans>No gap recorded. Run a fit check on an application to find any.</Trans>}
							/>
						) : (
							<ul data-stagger className="grid gap-3 lg:grid-cols-2">
								{data.gaps.map((gap) => (
									<Gap key={gap.skill} gap={gap} />
								))}
							</ul>
						)}
					</>
				)}
			</PageBody>
		</Page>
	);
}
