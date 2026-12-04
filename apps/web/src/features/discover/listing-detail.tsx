import type { DismissReason, ListingCheck, ListingView } from "@reactive-resume/schema/listings";
import type { ReactNode } from "react";
import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { getJobSource } from "@reactive-resume/schema/job-sources";
import { comparePay, type VisaFact, visaFactsFor } from "@reactive-resume/schema/visa-facts";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Spinner } from "@reactive-resume/ui/components/spinner";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { countryName } from "@reactive-resume/utils/region";
import { checkLabel, deadlineText, isStale, monogram, relativeDays, salaryText, STALE_AFTER_DAYS } from "./format";
import { listingSignals, PostingSignalList, PostingVerdictBadge } from "./posting-checks";
import { EmployerRegisterCheck } from "@/features/autopilot/sponsor-check";
import { useNow } from "@/features/career/shared";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

export const arrangementLabel = (value: ListingView["arrangement"]) =>
	value === "remote" ? t`Remote` : value === "hybrid" ? t`Hybrid` : value === "onsite" ? t`On-site` : null;

export const typeLabel = (value: ListingView["employmentType"]) =>
	({
		"full-time": t`Full-time`,
		"part-time": t`Part-time`,
		contract: t`Contract`,
		temporary: t`Temporary`,
		apprenticeship: t`Apprenticeship`,
		other: t`Other`,
	})[value ?? "other"];

/** Where the role is, as the listing gives it. A missing place is stated, not guessed. */
export function placeText(listing: ListingView, locale: string): string {
	const place = [listing.city, listing.country ? countryName(listing.country, locale) : null]
		.filter(Boolean)
		.join(", ");
	return place || listing.locations[0] || t`Location not stated`;
}

const stageLabel = (status: NonNullable<ListingView["applicationStatus"]>) =>
	({
		saved: t`saved`,
		applied: t`applied`,
		screening: t`screening`,
		interview: t`interview`,
		offer: t`offer`,
		closed: t`closed`,
	})[status];

export function SampleBadge() {
	return (
		<Badge className="bg-sample-soft text-sample-text">
			<Trans>Sample listing</Trans>
		</Badge>
	);
}

function Block({ title, children, note }: { title: string; children: ReactNode; note?: string }) {
	return (
		<section className="grid gap-2 border-t border-line pt-4">
			<h3 className="text-sm font-semibold text-ink">{title}</h3>
			{note && <p className="text-[13px]/[18px] text-ink-3">{note}</p>}
			{children}
		</section>
	);
}

function CheckList({
	checks,
	icon,
	tone,
}: {
	checks: ListingCheck[];
	icon: "check-circle" | "warning-circle" | "question";
	tone: string;
}) {
	return (
		<ul className="grid gap-1.5">
			{checks.map((check) => (
				<li key={check.id} className="flex items-start gap-2 text-sm/5">
					<Icon name={icon} size={16} className={`mt-0.5 shrink-0 ${tone}`} />
					<span>
						<span className="font-medium text-ink">{checkLabel(check.id)}</span>
						{check.evidence && <span className="text-ink-2">{`: ${check.evidence}`}</span>}
					</span>
				</li>
			))}
		</ul>
	);
}

/** The four sponsorship states stay separate: an employer being registered is not the listing offering a visa. */
function Sponsorship({ listing }: { listing: ListingView }) {
	const offers = listing.sponsorship.filter((entry) => entry.state === "offers");
	const denies = listing.sponsorship.filter((entry) => entry.state === "denies");
	const exact = listing.sponsorRegisters.filter((entry) => entry.match === "exact");
	const possible = listing.sponsorRegisters.filter((entry) => entry.match === "possible");
	const row = (label: string, body: ReactNode) => (
		<div className="grid gap-0.5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-3">
			<dt className="text-[13px]/[18px] font-medium text-ink-2">{label}</dt>
			<dd className="text-sm/5 text-ink">{body}</dd>
		</div>
	);
	return (
		<Block
			title={t`Visa sponsorship evidence`}
			note={t`Evidence from the listing and from public registers. It is not an immigration decision and does not say whether you would qualify.`}
		>
			<dl className="grid gap-2.5">
				{row(
					t`Employer on a register`,
					exact.length > 0 ? (
						<span>
							{exact.map((entry) => (
								<span key={`${entry.market}${entry.organisation}`} className="block">
									{t`Listed on ${entry.registerName}`}
									{entry.registerDate ? ` (${entry.registerDate})` : ""}
									{entry.route ? ` · ${entry.route}` : ""}
								</span>
							))}
						</span>
					) : possible.length > 0 ? (
						<span>
							{t`Possible match, check the name yourself`}: {possible.map((entry) => entry.organisation).join(", ")}
						</span>
					) : (
						<span className="text-ink-3">
							<Trans>Not found in the registers we have imported. We hold registers for only some countries.</Trans>
						</span>
					),
				)}
				{row(
					t`Listing says it offers`,
					offers.length > 0 ? (
						<span>{offers.map((entry) => `“${entry.quote}”`).join(" ")}</span>
					) : (
						<span className="text-ink-3">
							<Trans>Nothing found</Trans>
						</span>
					),
				)}
				{row(
					t`Listing says it refuses`,
					denies.length > 0 ? (
						<span>{denies.map((entry) => `“${entry.quote}”`).join(" ")}</span>
					) : (
						<span className="text-ink-3">
							<Trans>Nothing found</Trans>
						</span>
					),
				)}
				{row(
					t`Overall`,
					offers.length === 0 && denies.length === 0 && exact.length === 0 ? (
						<span>
							<Trans>Unknown. The listing doesn't say, which is not the same as no.</Trans>
						</span>
					) : (
						<span>
							<Trans>See the three lines above. Confirm with the employer before you rely on it.</Trans>
						</span>
					),
				)}
			</dl>
			<EmployerRegisterCheck
				company={listing.company}
				country={listing.country}
				sentence={listing.explanation.sponsorRegister}
			/>
			{exact.concat(possible).map((entry) => (
				<a
					key={`${entry.market}${entry.registerName}${entry.organisation}`}
					href={entry.sourceUrl}
					target="_blank"
					rel="noopener noreferrer"
					className="w-fit text-[13px] text-accent-text underline-offset-2 hover:underline"
				>
					{entry.registerName}
				</a>
			))}
		</Block>
	);
}

/**
 * Published figures for work routes in the listing's country (UK, Netherlands, Ireland so far), each with its official
 * page and the date it was read. Pay is compared only in the same currency and period; nothing here says whether the
 * person would qualify.
 */
function VisaFacts({ listing }: { listing: ListingView }) {
	const facts = visaFactsFor(listing.country);
	if (facts.length === 0) return null;
	const comparison = (fact: VisaFact) => {
		const result = comparePay(listing.salary, fact.amount);
		if (result === "above") return t`The listed pay is at or above this figure.`;
		if (result === "below") return t`The listed pay is below this figure.`;
		if (result === "spans") return t`This figure falls inside the listed pay range.`;
		return null;
	};
	return (
		<Block
			title={t`Published visa figures`}
			note={t`Figures from official pages, with the date we read them. Rules change and the official page wins. This does not say whether you would qualify.`}
		>
			<ul className="grid gap-3">
				{facts.map((fact) => {
					const compared = comparison(fact);
					return (
						<li key={fact.id} className="grid gap-0.5">
							<span className="text-[13px]/[18px] font-medium text-ink-2">{fact.route}</span>
							<span className="text-sm/5 text-ink">{fact.summary}</span>
							{compared && <span className="text-[13px]/[18px] text-ink-2">{compared}</span>}
							<span className="text-xs/4 text-ink-3">
								{fact.validity}{" "}
								<a
									href={fact.sourceUrl}
									target="_blank"
									rel="noopener noreferrer"
									className="text-accent-text underline-offset-2 hover:underline"
								>
									<Trans>Official page, read {fact.checkedOn}</Trans>
								</a>
							</span>
						</li>
					);
				})}
			</ul>
		</Block>
	);
}

const dismissText = (reason: DismissReason) =>
	({
		"not-my-field": t`not my field`,
		"wrong-level": t`wrong level`,
		"wrong-place": t`wrong place`,
		employer: t`not this employer`,
		pay: t`pay`,
		other: t`other`,
	})[reason];

export function ListingDetail({ listing, onClose }: { listing: ListingView; onClose?: () => void }) {
	const { i18n } = useLingui();
	const now = useNow();
	const queryClient = useQueryClient();
	const navigate = useNavigate();
	const refresh = () => queryClient.invalidateQueries({ queryKey: orpc.discover.key() });
	const setState = useMutation({
		...orpc.discover.setState.mutationOptions(),
		onSuccess: refresh,
		onError: (error) => toastError(error, t`Couldn't update this listing. Try again.`),
	});
	const prepare = useMutation({
		...orpc.discover.prepareApplication.mutationOptions(),
		onSuccess: async ({ applicationId }) => {
			await refresh();
			void queryClient.invalidateQueries({ queryKey: orpc.applications.key() });
			await navigate({
				to: "/dashboard/applications/$applicationId/{-$tab}",
				params: { applicationId, tab: "fit" },
			});
		},
		onError: (error) => toastError(error, t`Couldn't start this application. Try again.`),
	});
	const pay = salaryText(listing.salary, i18n.locale);
	const posted = relativeDays(listing.postedAt, now, i18n.locale);
	const { explanation } = listing;
	const employer = useMutation({
		...orpc.discover.setEmployerPreference.mutationOptions(),
		onSuccess: refresh,
		onError: (error) => toastError(error, t`Couldn't change this. Try again.`),
	});
	const [reasonOpen, setReasonOpen] = useState(false);
	const busy = setState.isPending || prepare.isPending || employer.isPending;
	const toggleState = (state: "saved" | "dismissed" | "applied") => {
		setState.mutate({ id: listing.id, state: listing.userState === state ? null : state });
		setReasonOpen(false);
	};
	const dismiss = (reason?: DismissReason) => {
		setState.mutate({ id: listing.id, state: "dismissed", reason });
		setReasonOpen(false);
	};
	const closing = deadlineText(listing.deadline, now);
	const stale = isStale(listing.lastCheckedAt, now);
	// Wording a source requires beside its records, from the registry.
	const attribution = getJobSource(listing.source.registryId)?.attribution;

	return (
		<article className="grid gap-4" aria-labelledby={`listing-${listing.id}`}>
			<header className="grid gap-3">
				<div className="flex items-start gap-3">
					<span
						aria-hidden="true"
						className="grid size-11 shrink-0 place-items-center rounded-lg bg-accent-soft text-sm font-semibold text-accent-text"
					>
						{monogram(listing.company)}
					</span>
					<div className="grid min-w-0 gap-0.5">
						<h2 id={`listing-${listing.id}`} className="t-page-title [overflow-wrap:anywhere]">
							{listing.title}
						</h2>
						<p className="text-[15px]/[22px] text-ink-2">
							{listing.company} · {placeText(listing, i18n.locale)}
						</p>
					</div>
				</div>
				<div className="flex flex-wrap items-center gap-1.5">
					{listing.isSample && <SampleBadge />}
					{listing.status === "closed" && (
						<Badge variant="warn">
							<Trans>Closed on the source</Trans>
						</Badge>
					)}
					{listing.status !== "closed" && stale && (
						<Badge variant="warn">
							<Trans>Not re-checked for {STALE_AFTER_DAYS}+ days</Trans>
						</Badge>
					)}
					{listing.isNew && (
						<Badge variant="accent">
							<Trans>New since your last visit</Trans>
						</Badge>
					)}
					{listing.kind === "internship" && (
						<Badge variant="info">
							<Trans>Internship</Trans>
						</Badge>
					)}
					{closing && <Badge variant="info">{closing}</Badge>}
					{listing.employerPreference === "follow" && (
						<Badge variant="accent">
							<Trans>Following this employer</Trans>
						</Badge>
					)}
				</div>
				<dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border-[1.5px] border-outline bg-line text-sm">
					{[
						[t`Pay`, pay ?? t`Not published`],
						[
							t`Work`,
							[arrangementLabel(listing.arrangement), listing.employmentType ? typeLabel(listing.employmentType) : null]
								.filter(Boolean)
								.join(" · ") || t`Not stated`,
						],
						[t`Posted`, posted ?? t`Date not stated`],
						[t`Closes`, listing.deadline ?? t`Not stated`],
					].map(([label, value]) => (
						<div key={label} className="grid gap-0.5 bg-raised px-3 py-2">
							<dt className="text-[12px]/[16px] text-ink-3">{label}</dt>
							<dd className="font-medium [overflow-wrap:anywhere] text-ink">{value}</dd>
						</div>
					))}
				</dl>
			</header>

			{listing.isSample && (
				<p role="note" className="rounded-lg bg-sample-soft px-3 py-2 text-[13px]/[18px] text-sample-text">
					<Trans>
						This is a made-up listing for reviewing the product. The employer, pay and link are not real, and you can't
						apply to it.
					</Trans>
				</p>
			)}

			<div className="flex flex-wrap gap-2">
				<Button onClick={() => prepare.mutate({ id: listing.id })} disabled={busy}>
					{prepare.isPending ? <Spinner /> : <Icon name="file-text" />}
					{listing.applicationId ? <Trans>Open application</Trans> : <Trans>Start an application</Trans>}
				</Button>
				<Button
					variant="secondary"
					onClick={() => toggleState("saved")}
					disabled={busy}
					aria-pressed={listing.userState === "saved"}
				>
					<Icon name="bookmark-simple" />
					{listing.userState === "saved" ? <Trans>Saved</Trans> : <Trans>Save</Trans>}
				</Button>
				<Button
					variant="ghost"
					onClick={() =>
						listing.userState === "dismissed" ? toggleState("dismissed") : setReasonOpen((open) => !open)
					}
					disabled={busy}
					aria-pressed={listing.userState === "dismissed"}
					aria-expanded={listing.userState === "dismissed" ? undefined : reasonOpen}
				>
					{listing.userState === "dismissed" ? <Trans>Bring back</Trans> : <Trans>Not relevant</Trans>}
				</Button>
				{onClose && (
					<Button variant="ghost" onClick={onClose} className="lg:hidden">
						<Trans>Close</Trans>
					</Button>
				)}
			</div>
			{reasonOpen && (
				<div role="group" aria-label={t`Why isn't it relevant?`} className="grid gap-2 rounded-lg bg-sunken p-3">
					<p className="text-[13px]/[18px] text-ink-2">
						<Trans>Optional. This only shapes your own lists and is never shown to anyone.</Trans>
					</p>
					<div className="flex flex-wrap gap-1.5">
						{(
							[
								["not-my-field", t`Not my field`],
								["wrong-level", t`Wrong level`],
								["wrong-place", t`Wrong place`],
								["employer", t`Not this employer`],
								["pay", t`Pay`],
								["other", t`Other`],
							] as const
						).map(([reason, label]) => (
							<Button key={reason} variant="secondary" size="sm" disabled={busy} onClick={() => dismiss(reason)}>
								{label}
							</Button>
						))}
						<Button variant="ghost" size="sm" disabled={busy} onClick={() => dismiss()}>
							<Trans>Skip, just set aside</Trans>
						</Button>
					</div>
				</div>
			)}
			{listing.userState === "dismissed" && listing.dismissReason && (
				<p className="text-[13px]/[18px] text-ink-3">
					<Trans>Set aside. You said: {dismissText(listing.dismissReason)}.</Trans>
				</p>
			)}
			<div className="flex flex-wrap gap-2">
				<Button
					variant="ghost"
					size="sm"
					disabled={busy}
					aria-pressed={listing.employerPreference === "follow"}
					onClick={() =>
						employer.mutate({ id: listing.id, kind: listing.employerPreference === "follow" ? null : "follow" })
					}
				>
					<Icon name="star" />
					{listing.employerPreference === "follow" ? (
						<Trans>Following {listing.company}</Trans>
					) : (
						<Trans>Follow {listing.company}</Trans>
					)}
				</Button>
				<Button
					variant="ghost"
					size="sm"
					disabled={busy}
					aria-pressed={listing.employerPreference === "hide"}
					onClick={() =>
						employer.mutate({ id: listing.id, kind: listing.employerPreference === "hide" ? null : "hide" })
					}
				>
					<Icon name="eye-slash" />
					{listing.employerPreference === "hide" ? (
						<Trans>Showing {listing.company} again</Trans>
					) : (
						<Trans>Hide {listing.company}</Trans>
					)}
				</Button>
			</div>
			{listing.isSample && (
				<p className="text-[13px]/[18px] text-ink-3">
					<Trans>
						Starting an application from a sample listing creates a practice application, so you can try the tailoring
						and review steps. Nothing is sent to anyone.
					</Trans>
				</p>
			)}
			{listing.applicationStatus && (
				<p className="text-[13px]/[18px] text-ink-2">
					<Trans>Your application is at the</Trans>{" "}
					<strong className="font-semibold text-ink">{stageLabel(listing.applicationStatus)}</strong>{" "}
					<Trans>stage. It changes only when you change it.</Trans>
				</p>
			)}

			<Block
				title={t`Why this matched`}
				note={t`Each line compares one of your criteria with what the listing says. There is no score.`}
			>
				{explanation.reasons.length > 0 ? (
					<CheckList checks={explanation.reasons} icon="check-circle" tone="text-accent-text" />
				) : (
					<p className="text-sm text-ink-3">
						<Trans>No filters are set, so there is nothing to compare yet.</Trans>
					</p>
				)}
				{explanation.gaps.length > 0 && (
					<>
						<h4 className="pt-2 text-[13px] font-semibold text-ink-2">
							<Trans>Where it doesn't fit</Trans>
						</h4>
						<CheckList checks={explanation.gaps} icon="warning-circle" tone="text-warn-text" />
					</>
				)}
				{explanation.unknowns.length > 0 && (
					<>
						<h4 className="pt-2 text-[13px] font-semibold text-ink-2">
							<Trans>The listing doesn't say</Trans>
						</h4>
						<CheckList checks={explanation.unknowns} icon="question" tone="text-ink-3" />
					</>
				)}
				{explanation.skillsToConfirm.length > 0 && (
					<>
						<h4 className="pt-2 text-[13px] font-semibold text-ink-2">
							<Trans>Skills it names that aren't in your confirmed facts</Trans>
						</h4>
						<p className="text-[13px]/[18px] text-ink-3">
							<Trans>These are questions, not claims. Add one to your career facts only if it's true.</Trans>
						</p>
						<ul className="flex flex-wrap gap-1.5">
							{explanation.skillsToConfirm.map((skill) => (
								<li key={skill} className="rounded-sm bg-sunken px-2 py-0.5 text-[13px] text-ink-2">
									{skill}
								</li>
							))}
						</ul>
					</>
				)}
			</Block>

			<Block title={t`Worth checking`}>
				<div className="pb-1">
					<PostingVerdictBadge signals={listingSignals(listing, now)} />
				</div>
				<PostingSignalList signals={listingSignals(listing, now)} />
			</Block>

			<Sponsorship listing={listing} />
			<VisaFacts listing={listing} />

			<Block title={t`Applicants`}>
				{listing.applicantCount ? (
					<p className="text-sm/5 text-ink">
						{listing.applicantCount.kind === "approximate"
							? t`About ${listing.applicantCount.value}`
							: listing.applicantCount.value}{" "}
						<span className="text-ink-3">
							{`· ${listing.applicantCount.definition} · ${listing.applicantCount.source}, ${new Date(listing.applicantCount.asOf).toLocaleDateString(i18n.locale)}`}
						</span>
					</p>
				) : (
					<p className="text-sm/5 text-ink-3">
						<Trans>Applicant count unavailable. This source doesn't publish one.</Trans>
					</p>
				)}
			</Block>

			<Block
				title={t`Source and freshness`}
				note={
					stale
						? t`We last checked this ${STALE_AFTER_DAYS}+ days ago, so it may have closed. Check the original before you spend time on it.`
						: t`These are the times we saw it, not the employer's. A listing can close between checks.`
				}
			>
				<dl className="grid gap-1 text-sm/5">
					<div className="flex flex-wrap gap-x-2">
						<dt className="text-ink-3">
							<Trans>From</Trans>
						</dt>
						<dd className="text-ink">{listing.source.label}</dd>
					</div>
					<div className="flex flex-wrap gap-x-2">
						<dt className="text-ink-3">
							<Trans>First seen</Trans>
						</dt>
						<dd className="text-ink">{new Date(listing.firstSeenAt).toLocaleString(i18n.locale)}</dd>
					</div>
					<div className="flex flex-wrap gap-x-2">
						<dt className="text-ink-3">
							<Trans>Last checked</Trans>
						</dt>
						<dd className="text-ink">{new Date(listing.lastCheckedAt).toLocaleString(i18n.locale)}</dd>
					</div>
					{listing.deadline && (
						<div className="flex flex-wrap gap-x-2">
							<dt className="text-ink-3">
								<Trans>Deadline</Trans>
							</dt>
							<dd className="text-ink">{listing.deadline}</dd>
						</div>
					)}
					{listing.internship && (
						<div className="flex flex-wrap gap-x-2">
							<dt className="text-ink-3">
								<Trans>Internship</Trans>
							</dt>
							<dd className="text-ink">
								{[
									listing.internship.durationWeeks ? t`${listing.internship.durationWeeks} weeks` : null,
									listing.internship.startDate ? t`starts ${listing.internship.startDate}` : null,
								]
									.filter(Boolean)
									.join(", ") || t`Length and start not stated`}
							</dd>
						</div>
					)}
				</dl>
				{!listing.isSample && attribution && <p className="text-[13px]/[18px] text-ink-2">{attribution}</p>}
				{!listing.isSample && (
					<a
						href={listing.applyUrl ?? listing.listingUrl}
						target="_blank"
						rel="noopener noreferrer"
						className="inline-flex w-fit items-center gap-1 text-sm font-medium text-accent-text underline-offset-2 hover:underline"
					>
						<Icon name="arrow-square-out" size={16} />
						<Trans>Open the original listing</Trans>
					</a>
				)}
				{listing.alsoListedBy.length > 0 && (
					<p className="text-[13px]/[18px] text-ink-3">
						<Trans>Also listed by:</Trans> {listing.alsoListedBy.map((entry) => entry.sourceLabel).join(", ")}
					</p>
				)}
			</Block>

			{!listing.isSample && (
				<Block title={t`Applied on the employer's site?`}>
					<p className="text-[13px]/[18px] text-ink-3">
						<Trans>
							Opening a listing doesn't mean you applied. If you applied there yourself, tell us and we'll track it.{" "}
							{appName}
							never submits an application for you: there is no automated submission, and none is offered until a
							verified integration exists.
						</Trans>
					</p>
					<Button
						variant="secondary"
						size="sm"
						className="w-fit"
						onClick={() => toggleState("applied")}
						disabled={busy}
						aria-pressed={listing.userState === "applied"}
					>
						{listing.userState === "applied" ? <Trans>I applied · undo</Trans> : <Trans>I applied there myself</Trans>}
					</Button>
				</Block>
			)}

			<Block title={t`Description`} note={t`Shown as plain text, exactly as the source gave it.`}>
				{listing.description ? (
					<p className="max-h-96 overflow-y-auto text-sm/6 [overflow-wrap:anywhere] whitespace-pre-wrap text-ink-2">
						{listing.description}
					</p>
				) : (
					<p className="text-sm text-ink-3">
						<Trans>The source gave no description.</Trans>
					</p>
				)}
			</Block>
		</article>
	);
}
