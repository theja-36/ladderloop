import type { WorkspaceTabProps } from "@/features/career/workspace/shell";
import type { PostingSignal } from "@reactive-resume/utils/posting-signals";
import { plural, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Icon } from "@reactive-resume/ui/components/icon";
import {
	OLD_AFTER_DAYS,
	postingSignals,
	postingVerdict,
	RECHECK_AFTER_DAYS,
} from "@reactive-resume/utils/posting-signals";
import { countryName } from "@reactive-resume/utils/region";
import { detectSponsorshipEvidence } from "@reactive-resume/utils/sponsorship";
import { SectionHeading } from "@/components/calm/section-heading";
import { useCareerTime, useNow } from "@/features/career/shared";
import { orpc } from "@/libs/orpc/client";

function signalText(signal: PostingSignal): string {
	const { days = 0, count = 0 } = signal;
	switch (signal.code) {
		case "closed": {
			return t`The source no longer lists it as open.`;
		}
		case "deadline-passed": {
			return t`The stated closing date has passed.`;
		}
		case "asks-payment": {
			return t`It mentions a fee or deposit. Don't pay to apply; check with the employer directly.`;
		}
		case "chat-app-contact": {
			return t`It asks you to apply or get in touch over a chat app.`;
		}
		case "unclear-employer": {
			return t`It doesn't name the employer. It may be an agency; ask who the job is with.`;
		}
		case "reposted": {
			return plural(count, {
				one: "A listing like it from this employer was closed before this one appeared.",
				other: "# listings like it from this employer were closed before this one appeared.",
			});
		}
		case "not-rechecked": {
			return t`Not checked for ${days} days (we flag more than ${RECHECK_AFTER_DAYS}).`;
		}
		case "old": {
			return t`Posted ${days} days ago (we flag more than ${OLD_AFTER_DAYS}).`;
		}
		case "also-listed": {
			return plural(count, {
				one: "Also listed by # other source.",
				other: "Also listed by # other sources.",
			});
		}
		case "thin": {
			return plural(count, {
				one: "The description is short: # word.",
				other: "The description is short: # words.",
			});
		}
		case "no-pay": {
			return t`No pay is stated.`;
		}
		case "no-location": {
			return t`No place of work is stated.`;
		}
		case "free-mail-contact": {
			return t`It asks you to write to a free personal email address, not a company one.`;
		}
		case "asks-for-id-or-bank": {
			return t`It asks for ID or bank details before any offer. Never send these to apply.`;
		}
		case "buy-equipment": {
			return t`It asks you to buy equipment or deal with a cheque first. This is a common scam.`;
		}
		case "guaranteed-income": {
			return t`It promises a guaranteed job or fixed high earnings. Real employers don't.`;
		}
		case "no-interview-hire": {
			return t`It says you are hired without an interview.`;
		}
	}
}

/** The signals for a listing view, computed one way for the list rows and the detail. */
export function listingSignals(
	listing: {
		company: string;
		description: string;
		postedAt?: string | null;
		deadline?: string | null;
		salary?: unknown;
		city?: string | null;
		country?: string | null;
		locations: readonly unknown[];
		arrangement?: string | null;
		lastCheckedAt?: string | null;
		status: string;
		earlierClosed?: number;
		alsoListedBy: readonly unknown[];
	},
	now: Date,
): PostingSignal[] {
	return postingSignals(
		{
			company: listing.company,
			description: listing.description,
			postedAt: listing.postedAt ?? null,
			deadline: listing.deadline ?? null,
			hasPay: Boolean(listing.salary),
			hasLocation: Boolean(
				listing.city || listing.country || listing.locations.length > 0 || listing.arrangement === "remote",
			),
			lastCheckedAt: listing.lastCheckedAt ?? null,
			closed: listing.status === "closed",
			...(listing.earlierClosed === undefined ? {} : { earlierClosed: listing.earlierClosed }),
			alsoListed: listing.alsoListedBy.length,
		},
		now,
	);
}

/** The one-line label for a list row or a header, from the same signals. Never a guarantee. */
export function PostingVerdictBadge({ signals }: { signals: PostingSignal[] }) {
	const verdict = postingVerdict(signals);
	if (verdict === "strong-scam-signs") {
		return (
			<Badge variant="danger">
				<Icon name="warning-circle" />
				<Trans>Strong scam signs</Trans>
			</Badge>
		);
	}
	if (verdict === "check-first") {
		return (
			<Badge variant="warn">
				<Trans>Check first</Trans>
			</Badge>
		);
	}
	return (
		<Badge variant="outline">
			<Icon name="check" />
			<Trans>No scam signs found</Trans>
		</Badge>
	);
}

/** Each reason on its own line, with the posting's words where they caused it. No score and no verdict. */
export function PostingSignalList({ signals }: { signals: PostingSignal[] }) {
	return (
		<>
			{signals.length === 0 ? (
				<p className="text-sm text-ink-2">
					<Trans>None of our checks flagged anything.</Trans>
				</p>
			) : (
				<ul className="grid gap-1.5">
					{signals.map((signal) => (
						<li key={signal.code} className="flex items-start gap-2 text-sm/5">
							<Icon
								name={signal.level === "check" ? "warning-circle" : "question"}
								size={16}
								className={`mt-0.5 shrink-0 ${signal.level === "check" ? "text-warn-text" : "text-ink-3"}`}
							/>
							<span className="min-w-0 [overflow-wrap:anywhere] text-ink">
								{signalText(signal)}
								{signal.quote && <span className="block text-ink-3">“{signal.quote}”</span>}
							</span>
						</li>
					))}
				</ul>
			)}
			<p className="text-[12px]/[16px] text-ink-3">
				<Trans>
					These are reasons to look closer. They don't show that a job is fake, filled or a scam, and no flag doesn't
					show it's real.
				</Trans>
			</p>
		</>
	);
}

function Registers({ applicationId }: { applicationId: string }) {
	const { locale } = useCareerTime();
	const check = useQuery(orpc.discover.registerCheck.queryOptions({ input: { applicationId } }));
	if (check.isPending)
		return (
			<p role="status" className="text-sm text-ink-2">
				<Trans>Loading…</Trans>
			</p>
		);
	if (check.isError)
		return (
			<p role="alert" className="text-sm text-danger-text">
				<Trans>Couldn't check the sponsor registers. Reload to try again.</Trans>
			</p>
		);
	const { country, registers, matches } = check.data;
	if (!country)
		return (
			<p className="text-sm text-ink-2">
				<Trans>Add the job's country to this application to check a sponsor register.</Trans>
			</p>
		);
	const place = countryName(country, locale);
	if (registers.length === 0)
		return (
			<p className="text-sm text-ink-2">
				<Trans>No sponsor register has been imported for {place}, so this is unknown.</Trans>
			</p>
		);
	return (
		<ul className="grid gap-1 text-sm text-ink">
			{matches.length === 0 &&
				registers.map(({ registerName, registerDate }) => (
					<li key={registerName}>
						{registerDate
							? t`The employer's name isn't on ${registerName} (dated ${registerDate}). Names can differ; search the register yourself.`
							: t`The employer's name isn't on ${registerName}. Names can differ; search the register yourself.`}
					</li>
				))}
			{matches.map((match) => {
				const { registerName, registerDate, organisation } = match;
				return (
					<li key={`${registerName}:${organisation}`}>
						{match.match === "exact"
							? t`${organisation} is listed on ${registerName}.`
							: t`Possible match on ${registerName}, check the name yourself: ${organisation}.`}{" "}
						{registerDate && <span className="text-ink-3">{t`Register dated ${registerDate}.`}</span>}{" "}
						<a
							href={match.sourceUrl}
							target="_blank"
							rel="noopener noreferrer"
							className="text-accent-text underline underline-offset-2"
						>
							<Trans>Open the register</Trans>
						</a>
					</li>
				);
			})}
		</ul>
	);
}

/** The same checks for a posting you saved yourself, from any site. Nothing here is fetched from the posting's page. */
export function PostingChecks({ application }: { application: WorkspaceTabProps["application"] }) {
	const now = useNow();
	const description = application.jobDescription?.trim() ?? "";
	if (!description) return null;
	const signals = postingSignals(
		{
			company: application.company,
			description,
			deadline: application.deadline,
			hasPay: Boolean(application.salary || application.salaryDetail),
			hasLocation: Boolean(application.location || application.workArrangement === "remote"),
		},
		now,
	);
	const sponsorship = detectSponsorshipEvidence(description);
	return (
		<div className="grid gap-3">
			<section aria-labelledby="posting-checks" className="grid gap-2">
				<SectionHeading id="posting-checks">
					<Trans>About this posting</Trans>
				</SectionHeading>
				<PostingSignalList signals={signals} />
			</section>
			<section aria-labelledby="posting-sponsorship" className="grid gap-2">
				<SectionHeading id="posting-sponsorship">
					<Trans>Visa sponsorship evidence</Trans>
				</SectionHeading>
				{sponsorship.length === 0 ? (
					<p className="text-sm text-ink-2">
						<Trans>The posting says nothing we recognise about sponsorship. That is unknown, not a no.</Trans>
					</p>
				) : (
					<ul className="grid gap-1 text-sm text-ink">
						{sponsorship.map((line) => (
							<li key={`${line.state}:${line.quote}`} className="[overflow-wrap:anywhere]">
								<span className="font-medium">
									{line.state === "offers" ? <Trans>Says it offers:</Trans> : <Trans>Says it doesn't:</Trans>}
								</span>{" "}
								“{line.quote}”
							</li>
						))}
					</ul>
				)}
				<Registers applicationId={application.id} />
				<p className="text-[12px]/[16px] text-ink-3">
					<Trans>
						This is evidence about the posting and the employer. It doesn't say whether you would qualify for a visa.
					</Trans>
				</p>
			</section>
		</div>
	);
}
