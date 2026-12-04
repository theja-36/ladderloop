import type { Dated, Question, RecordedApplication } from "./records-answer";
import type { ReactNode } from "react";
import { plural, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { APPLICATION_STATUSES } from "@reactive-resume/schema/applications/data";
import { Button } from "@reactive-resume/ui/components/button";
import { Input } from "@reactive-resume/ui/components/input";
import { isolate } from "@reactive-resume/utils/string";
import { datesAhead, QUIET_AFTER_DAYS, quietApplications, readQuestion } from "./records-answer";
import { useCareerTime } from "./shared";
import { applicationsFullListQueryOptions } from "@/features/applications/queries";
import { getStageLabel } from "@/features/applications/stages";
import { guideCopy } from "@/features/guide/copy";
import { orpc } from "@/libs/orpc/client";

type Asked = Question & { id: number; text: string };

/** Each answer line names the record it came from, and opens it. */
function Cited({ application, children }: { application: { id: string; company: string }; children: ReactNode }) {
	return (
		<li className="grid gap-0.5 border-b border-line py-2 last:border-b-0">
			<span className="text-sm [overflow-wrap:anywhere] text-ink">{children}</span>
			<Link
				to="/dashboard/applications/$applicationId/{-$tab}"
				params={{ applicationId: application.id }}
				className="w-fit text-xs/4 font-medium text-accent-text underline underline-offset-2"
			>
				<Trans>Record: {isolate(application.company)}</Trans>
			</Link>
		</li>
	);
}

const none = (text: ReactNode) => <p className="text-sm text-ink-2">{text}</p>;

function CompanyAnswer({ application }: { application: RecordedApplication }) {
	const { locale } = useCareerTime();
	const readiness = useQuery(orpc.guide.readiness.queryOptions({ input: { applicationId: application.id } }));
	const stage = getStageLabel(application.status);
	const findings = readiness.data?.findings.slice(0, 5) ?? [];
	return (
		<ul>
			<Cited application={application}>
				<Trans>
					{isolate(application.role)} at {isolate(application.company)} is marked {stage}.
				</Trans>
			</Cited>
			{findings.map((finding) => {
				const copy = guideCopy(finding, locale);
				return (
					<Cited key={`${finding.rule}:${finding.detail ?? ""}`} application={application}>
						<strong className="font-medium">{copy.title}.</strong> {copy.body}
					</Cited>
				);
			})}
			{readiness.isSuccess && findings.length === 0 && (
				<li className="py-2 text-sm text-ink-2">
					<Trans>The readiness rules found nothing to fix on it.</Trans>
				</li>
			)}
		</ul>
	);
}

function DatesAnswer({ dates }: { dates: Dated[] }) {
	const time = useCareerTime();
	const kind = {
		interview: t`Interview`,
		"follow-up": t`Follow-up`,
		offer: t`Offer reply due`,
		deadline: t`Closing date`,
	};
	if (dates.length === 0) return none(<Trans>Nothing dated is ahead in your applications.</Trans>);
	return (
		<ul>
			{dates.map((entry) => (
				<Cited key={`${entry.kind}:${entry.application.id}:${entry.at.toISOString()}`} application={entry.application}>
					{time.format(entry.at, { weekday: "short", day: "numeric", month: "short" })} · {kind[entry.kind]} ·{" "}
					{isolate(entry.application.company)}
				</Cited>
			))}
		</ul>
	);
}

function GapsAnswer({ applications }: { applications: readonly RecordedApplication[] }) {
	const overview = useQuery(orpc.readiness.overview.queryOptions({ input: {} }));
	if (overview.isPending) return none(<Trans>Loading…</Trans>);
	const rows = (overview.data?.gaps ?? [])
		.flatMap((gap) => {
			const application = applications.find((entry) => entry.id === gap.applications[0]?.id);
			return application ? [{ skill: gap.skill, count: gap.applications.length, application }] : [];
		})
		.slice(0, 8);
	if (rows.length === 0)
		return none(<Trans>No fit check has recorded a gap. Run one on an application to find any.</Trans>);
	return (
		<ul>
			{rows.map((row) => (
				<Cited key={row.skill} application={row.application}>
					{isolate(row.skill)}:{" "}
					{plural(row.count, {
						one: "marked missing for # application",
						other: "marked missing for # applications",
					})}
				</Cited>
			))}
		</ul>
	);
}

function Answer({ asked, applications }: { asked: Asked; applications: readonly RecordedApplication[] }) {
	const time = useCareerTime();
	const [now] = useState(() => new Date());
	if (asked.topic === "company")
		return (
			<div className="grid gap-3">
				{asked.applications.map((application) => (
					<CompanyAnswer key={application.id} application={application} />
				))}
				<p className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium text-accent-text">
					<Link to="/dashboard/career/outreach">
						<Trans>Draft a message to review</Trans>
					</Link>
				</p>
			</div>
		);
	if (asked.topic === "dates") return <DatesAnswer dates={datesAhead(applications, now, time.timeZone)} />;
	if (asked.topic === "gaps") return <GapsAnswer applications={applications} />;
	if (asked.topic === "waiting") {
		const quiet = quietApplications(applications, now);
		if (quiet.length === 0)
			return none(<Trans>No sent application has been quiet for {QUIET_AFTER_DAYS} days or more.</Trans>);
		return (
			<div className="grid gap-2">
				<ul>
					{quiet.map(({ application, days }) => (
						<Cited key={application.id} application={application}>
							{isolate(application.company)} ·{" "}
							{plural(days, { one: "# day with nothing recorded", other: "# days with nothing recorded" })}
						</Cited>
					))}
				</ul>
				<p className="text-[13px]/[18px] text-ink-2">
					<Trans>
						Next step: check your email, then draft a short follow-up if nothing came. Nothing is sent for you.
					</Trans>
				</p>
				<Link to="/dashboard/career/outreach" className="w-fit text-sm font-medium text-accent-text">
					<Trans>Draft a message to review</Trans>
				</Link>
			</div>
		);
	}
	if (asked.topic === "pipeline") {
		const rows = APPLICATION_STATUSES.map((status) => ({
			status,
			found: applications.filter((application) => application.status === status),
		})).filter((row) => row.found.length > 0);
		return (
			<ul>
				{rows.map(({ status, found }) => (
					<li key={status} className="grid gap-0.5 border-b border-line py-2 last:border-b-0">
						<span className="text-sm text-ink">
							{getStageLabel(status)}: {new Intl.NumberFormat(time.locale).format(found.length)}
						</span>
						<span className="flex flex-wrap gap-x-3 gap-y-1 text-xs/4 font-medium text-accent-text">
							{found.slice(0, 6).map((application) => (
								<Link
									key={application.id}
									to="/dashboard/applications/$applicationId/{-$tab}"
									params={{ applicationId: application.id }}
									className="underline underline-offset-2"
								>
									{isolate(application.company)}
								</Link>
							))}
						</span>
					</li>
				))}
			</ul>
		);
	}
	return none(
		<Trans>
			I can't answer that without AI. I can answer about an employer by name, your dates, who you're waiting on, your
			skill gaps and your pipeline.
		</Trans>,
	);
}

/** The coach without a model: questions about the person's own applications, answered with the records behind them. */
export function AskRecords() {
	const id = useId();
	const applications = useQuery(applicationsFullListQueryOptions());
	const [text, setText] = useState("");
	const [asked, setAsked] = useState<Asked[]>([]);
	const records = applications.data ?? [];

	const ask = (value: string) => {
		const question = value.trim();
		if (!question || !applications.data) return;
		setAsked((current) => [...current, { id: current.length, text: question, ...readQuestion(question, records) }]);
		setText("");
	};

	const suggestions = [t`What dates are coming up?`, t`Who am I waiting on?`, t`What skills am I missing?`];

	return (
		<section aria-labelledby={`${id}-title`} className="grid gap-3">
			<h2 id={`${id}-title`} className="t-section-title">
				<Trans>Ask about your applications</Trans>
			</h2>
			<p className="text-[13px]/[19px] text-ink-3">
				<Trans>
					No AI: your question is matched by its words (English) and answered from your records, which each line links
					to.
				</Trans>
			</p>
			{applications.isError && (
				<p role="alert" className="text-sm text-danger-text">
					<Trans>Couldn't read your applications. Reload to try again.</Trans>
				</p>
			)}
			{applications.data && records.length === 0 && none(<Trans>Add an application first, then ask about it.</Trans>)}
			<div role="log" aria-label={t`Answers`} className="grid gap-4">
				{asked.map((entry) => (
					<div key={entry.id} className="grid gap-1.5">
						<p className="w-fit rounded-2xl rounded-es-md bg-sunken px-3.5 py-2 text-sm [overflow-wrap:anywhere] text-ink">
							{entry.text}
						</p>
						<Answer asked={entry} applications={records} />
					</div>
				))}
			</div>
			<form
				className="flex gap-2"
				onSubmit={(event) => {
					event.preventDefault();
					ask(text);
				}}
			>
				<Input
					value={text}
					maxLength={300}
					aria-label={t`Your question`}
					placeholder={t`Ask about an employer, dates or gaps`}
					onChange={(event) => setText(event.target.value)}
					className="min-w-0 flex-1"
				/>
				<Button type="submit" disabled={!text.trim() || !applications.data}>
					<Trans>Ask</Trans>
				</Button>
			</form>
			<div className="flex flex-wrap gap-2">
				{suggestions.map((suggestion) => (
					<Button key={suggestion} size="sm" variant="secondary" onClick={() => ask(suggestion)}>
						{suggestion}
					</Button>
				))}
			</div>
		</section>
	);
}
