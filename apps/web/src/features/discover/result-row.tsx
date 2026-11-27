import type { ListingView } from "@reactive-resume/schema/listings";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Icon } from "@reactive-resume/ui/components/icon";
import { cn } from "@reactive-resume/utils/style";
import { daysUntil, deadlineText, isStale, monogram, relativeDays, salaryText } from "./format";
import { arrangementLabel, placeText, SampleBadge } from "./listing-detail";

/** The evidence chips a row may carry. Each states one thing the source or a register said; none is a score. */
function Chips({ listing, now }: { listing: ListingView; now: Date }) {
	const offers = listing.sponsorship.some((entry) => entry.state === "offers");
	const registered = listing.sponsorRegisters.some((entry) => entry.match === "exact");
	const closes = deadlineText(listing.deadline, now);
	const closesSoon = (daysUntil(listing.deadline, now) ?? 99) <= 7;
	const arrangement = arrangementLabel(listing.arrangement);
	return (
		<span className="flex flex-wrap items-center gap-1">
			{listing.isSample && <SampleBadge />}
			{listing.isNew && (
				<Badge variant="accent">
					<Trans>New</Trans>
				</Badge>
			)}
			{listing.kind === "internship" && (
				<Badge variant="info">
					<Trans>Internship</Trans>
				</Badge>
			)}
			{arrangement && <Badge variant="neutral">{arrangement}</Badge>}
			{closes && <Badge variant={closesSoon ? "warn" : "neutral"}>{closes}</Badge>}
			{offers && (
				<Badge variant="accent">
					<Icon name="check-circle" />
					<Trans>Listing offers sponsorship</Trans>
				</Badge>
			)}
			{registered && (
				<Badge variant="outline">
					<Trans>Employer on a sponsor register</Trans>
				</Badge>
			)}
			{listing.employerPreference === "follow" && (
				<Badge variant="outline">
					<Icon name="star" />
					<Trans>Following</Trans>
				</Badge>
			)}
			{listing.userState === "saved" && (
				<Badge variant="neutral">
					<Icon name="bookmark-simple" />
					<Trans>Saved</Trans>
				</Badge>
			)}
			{listing.userState === "applied" && (
				<Badge variant="neutral">
					<Trans>Applied</Trans>
				</Badge>
			)}
			{listing.status === "closed" && (
				<Badge variant="warn">
					<Trans>Closed</Trans>
				</Badge>
			)}
			{listing.status === "open" && isStale(listing.lastCheckedAt, now) && (
				<Badge variant="warn">
					<Trans>Not checked recently</Trans>
				</Badge>
			)}
		</span>
	);
}

export function ResultRow({
	listing,
	selected,
	onOpen,
	locale,
	now,
}: {
	listing: ListingView;
	selected: boolean;
	onOpen: () => void;
	locale: string;
	now: Date;
}) {
	const pay = salaryText(listing.salary, locale);
	const posted = relativeDays(listing.postedAt, now, locale);
	const unknownCount = listing.explanation.unknowns.length;
	const matched = listing.explanation.reasons.length;
	return (
		<li>
			<button
				type="button"
				onClick={onOpen}
				aria-current={selected || undefined}
				className={cn(
					"group/card grid w-full grid-cols-[auto_minmax(0,1fr)] gap-x-3.5 gap-y-2 rounded-xl border bg-surface p-3.5 text-start transition-[border-color,background-color,box-shadow] duration-(--d2) ease-(--ease) hover:border-line-2 hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
					selected ? "border-accent bg-raised shadow-[0_0_0_1px_var(--accent)]" : "border-line",
				)}
			>
				<span
					aria-hidden
					className="grid size-10 place-items-center rounded-lg bg-sunken text-[13px] font-semibold tracking-wide text-ink-2"
				>
					{monogram(listing.company)}
				</span>
				<span className="grid min-w-0 gap-0.5">
					<span className="text-[15px]/[22px] font-semibold [overflow-wrap:anywhere] text-ink">{listing.title}</span>
					<span className="text-sm/5 [overflow-wrap:anywhere] text-ink-2">
						{listing.company} · {placeText(listing, locale)}
					</span>
				</span>
				<span className="col-start-2 grid gap-2">
					<span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px]/[18px] text-ink-2">
						<span className={pay ? "font-medium text-ink" : ""}>{pay ?? t`Pay not published`}</span>
						<span aria-hidden>·</span>
						<span>{posted ? t`Posted ${posted}` : t`Posted date not stated`}</span>
						{matched > 0 && (
							<>
								<span aria-hidden>·</span>
								<span>{matched === 1 ? t`Matches 1 of your criteria` : t`Matches ${matched} of your criteria`}</span>
							</>
						)}
						{unknownCount > 0 && (
							<>
								<span aria-hidden>·</span>
								<span className="text-ink-3">
									{unknownCount === 1 ? t`1 thing not stated` : t`${unknownCount} things not stated`}
								</span>
							</>
						)}
					</span>
					<Chips listing={listing} now={now} />
				</span>
			</button>
		</li>
	);
}
