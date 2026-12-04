import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Plural, Trans } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Badge } from "@reactive-resume/ui/components/badge";
import { buttonVariants } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Skeleton } from "@reactive-resume/ui/components/skeleton";
import { cn } from "@reactive-resume/utils/style";
import { useNow } from "./shared";
import { Doodle } from "@/components/art/doodle";
import { Stamp } from "@/components/art/stamp";
import { daysUntil, deadlineText, monogram, relativeDays, salaryText } from "@/features/discover/format";
import { placeText } from "@/features/discover/listing-detail";
import { orpc } from "@/libs/orpc/client";

/**
 * Plan's window onto Discover: what matches the person's own search setup, what is new since they last looked and what
 * closes soon. Every number comes from the same query Discover runs. With no live source it says so; it never fills
 * the space with invented roles, and sample listings keep their label.
 */
export function DiscoverBriefing() {
	const { i18n } = useLingui();
	const now = useNow();
	const query = useQuery(
		orpc.discover.search.queryOptions({ input: { tab: "for-you", query: {}, sort: "newest", page: 0 } }),
	);
	if (query.isPending) return <Skeleton className="mt-5 h-44 rounded-xl" />;
	// Plan must not fail because Discover did: its own errors belong on Discover.
	if (query.isError) return null;
	const result = query.data;
	const closingSoon = result.items.filter((item) => {
		const days = daysUntil(item.deadline, now);
		return days !== null && days >= 0 && days <= 7;
	}).length;
	const top = result.items.slice(0, 3);
	const stats = [
		{ label: t`Match your setup`, value: result.total },
		{ label: t`New since your last visit`, value: result.newSinceVisit },
		{ label: t`Closing within a week`, value: closingSoon, note: t`on this page of results` },
	];
	return (
		<section
			aria-labelledby="plan-discover"
			className="relative mt-8 grid gap-4 overflow-hidden rounded-2xl border-[1.5px] border-outline bg-raised p-5 shadow-card sm:p-6 dark:bg-surface"
		>
			<div className="flex flex-wrap items-start justify-between gap-3">
				<Doodle name="globe" width={44} className="-my-1 -rotate-6 max-sm:hidden" />
				<div className="me-auto grid gap-0.5">
					<h2 id="plan-discover" className="t-section-title">
						<Trans>From Discover</Trans>
					</h2>
					<p className="text-[13px]/[18px] text-ink-3">
						<Trans>Built from your search setup. No scores, and nothing guessed from your resume.</Trans>
					</p>
				</div>
				<Link to="/dashboard/discover" className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}>
					<Trans>Open Discover</Trans>
					<Icon name="arrow-right" />
				</Link>
			</div>

			{result.visibleOpenCount === 0 ? (
				<p className="text-sm/6 text-ink-2">
					<Trans>
						No job source is switched on in this environment, so there is nothing to match yet. That is a coverage gap,
						not a sign that nothing is out there. You can still save jobs you find yourself.
					</Trans>
				</p>
			) : (
				<>
					{result.hasSample && (
						<p role="note" className="rounded-lg bg-sample-soft px-3 py-2 text-[13px]/[18px] text-sample-text">
							<Trans>These are sample listings made up for review, not real jobs.</Trans>
						</p>
					)}
					<dl className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border-[1.5px] border-outline bg-line">
						{stats.map((stat) => (
							<div key={stat.label} className="grid gap-0.5 bg-surface px-3 py-2.5">
								<dd className="t-big-number text-ink">{i18n.number(stat.value)}</dd>
								<dt className="text-[12px]/[16px] text-ink-3">{stat.label}</dt>
							</div>
						))}
					</dl>
					{top.length === 0 ? (
						<p className="text-sm text-ink-2">
							<Trans>Nothing matches your setup right now. Widen it, or look at everything in Discover.</Trans>
						</p>
					) : (
						<ul className="grid gap-1.5" aria-label={t`Newest matches`}>
							{top.map((listing) => {
								const pay = salaryText(listing.salary, i18n.locale);
								const posted = relativeDays(listing.postedAt, now, i18n.locale);
								const closes = deadlineText(listing.deadline, now);
								return (
									<li key={listing.id}>
										<Link
											to="/dashboard/discover"
											className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-transparent px-2 py-2 transition-colors duration-(--d1) hover:border-line hover:bg-surface focus-visible:outline-2 focus-visible:outline-ink sm:flex-nowrap"
										>
											<Stamp seed={listing.company} size={36}>
												{monogram(listing.company)}
											</Stamp>
											<span className="grid min-w-0 flex-1 gap-0.5">
												<span className="truncate text-sm font-medium text-ink">{listing.title}</span>
												<span className="truncate text-[13px]/[18px] text-ink-3">
													{[listing.company, placeText(listing, i18n.locale), pay, posted].filter(Boolean).join(" · ")}
												</span>
											</span>
											{/* On a phone the badges take their own line, so they don't squeeze the role's name away. */}
											<span className="flex basis-full flex-wrap gap-1.5 ps-12 empty:hidden sm:basis-auto sm:ps-0">
												{listing.isSample && <Badge className="bg-sample-soft text-sample-text">{t`Sample`}</Badge>}
												{!listing.isSample && listing.isNew && <Badge variant="accent">{t`New`}</Badge>}
												{closes && <Badge variant="info">{closes}</Badge>}
											</span>
										</Link>
									</li>
								);
							})}
						</ul>
					)}
					<p className="text-[12px]/[16px] text-ink-3">
						<Plural
							value={result.total}
							one="# listing matches. Every one shows its source and when it was last checked."
							other="# listings match. Every one shows its source and when it was last checked."
						/>
					</p>
				</>
			)}
		</section>
	);
}
