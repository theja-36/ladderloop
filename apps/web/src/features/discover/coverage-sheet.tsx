import type { Coverage, SourceHealth } from "@reactive-resume/schema/listings";
import { plural, t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@reactive-resume/ui/components/sheet";
import { countryName } from "@reactive-resume/utils/region";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

const gateText = (gate: SourceHealth["gate"]) =>
	({
		sample: t`Sample data for review`,
		"not-approved": t`Waiting for the owner's approval`,
		"no-adapter": t`No reader built yet`,
		"operator-off": t`Reading switched off by the operator`,
		allowed: t`Reading allowed`,
	})[gate];

const outcomeText = (outcome: NonNullable<SourceHealth["lastRun"]>["outcome"]) =>
	({
		ok: t`read fine`,
		partial: t`partly read, nothing closed because of it`,
		unchanged: t`unchanged since the last read`,
		quarantined: t`read but not trusted, nothing was stored`,
		error: t`failed`,
	})[outcome];

/** Operators only: sources are shared, so the server refuses this for everyone else. */
function PauseControl({ source }: { source: SourceHealth }) {
	const queryClient = useQueryClient();
	const mutation = useMutation({
		...orpc.discover.sources.setPaused.mutationOptions(),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.discover.coverage.key() }),
		onError: (error) => toastError(error, t`Couldn't change this source. Try again.`),
	});
	const paused = source.pausedAt !== null;
	return (
		<div className="grid gap-1">
			<Button
				variant="secondary"
				size="sm"
				className="w-fit"
				disabled={mutation.isPending}
				onClick={() => mutation.mutate({ id: source.id, paused: !paused })}
			>
				{paused ? <Trans>Resume reading</Trans> : <Trans>Pause reading</Trans>}
			</Button>
			{paused && (
				<p className="text-[13px]/[18px] text-ink-3">
					<Trans>
						Resuming only makes this source eligible again. It is still read only while it is approved and reading is
						switched on.
					</Trans>
				</p>
			)}
		</div>
	);
}

function Body({ coverage }: { coverage: Coverage }) {
	const { i18n } = useLingui();
	const live = coverage.sources.filter((source) => !source.isSample);
	return (
		<div className="grid gap-5 text-sm/5">
			<section className="grid gap-1.5">
				<h3 className="font-semibold text-ink">
					<Trans>Live listings</Trans>
				</h3>
				{coverage.liveTotal === 0 ? (
					<p className="text-ink-2">
						<Trans>
							None yet. No job source has been approved and switched on, so this workspace holds no real listings.
							Nothing here is invented to fill the gap.
						</Trans>
					</p>
				) : (
					<ul className="grid gap-1">
						{coverage.liveByCountry.map((row) => (
							<li key={row.country} className="flex justify-between gap-3">
								<span>{countryName(row.country, i18n.locale)}</span>
								<span className="text-ink-3">{row.count}</span>
							</li>
						))}
					</ul>
				)}
			</section>
			{coverage.staleLiveOpen > 0 && (
				<p role="note" className="rounded-lg bg-warn-soft px-3 py-2 text-[13px]/[18px] text-warn-text">
					<Trans>
						{coverage.staleLiveOpen} open listings haven't been checked in 14 days. They're marked as such and may have
						closed.
					</Trans>
				</p>
			)}
			{coverage.sampleEnabled && (
				<section className="grid gap-1.5">
					<h3 className="font-semibold text-ink">
						<Trans>Sample listings</Trans>
					</h3>
					<p className="text-ink-2">
						<Trans>
							{coverage.sampleTotal} made-up listings are switched on so you can review the product. They're always
							labelled and never mixed up with live ones.
						</Trans>
					</p>
				</section>
			)}
			<section className="grid gap-2">
				<h3 className="font-semibold text-ink">
					<Trans>Sources</Trans>
				</h3>
				{live.length === 0 ? (
					<p className="text-ink-2">
						<Trans>No live source is registered.</Trans>
					</p>
				) : (
					<ul className="grid gap-2">
						{live.map((source) => (
							<li key={source.id} className="grid gap-1 rounded-lg border border-line p-3">
								<div className="flex flex-wrap items-center justify-between gap-2">
									<span className="font-medium text-ink">{source.label}</span>
									<Badge variant={source.gate === "allowed" ? "accent" : "neutral"}>{gateText(source.gate)}</Badge>
								</div>
								<p className="text-[13px]/[18px] text-ink-3">
									{source.lastPolledAt
										? t`Last read ${new Date(source.lastPolledAt).toLocaleString(i18n.locale)}`
										: t`Never read`}
									{` · ${t`${source.openCount} open`}`}
									{source.staleOpenCount > 0 ? ` · ${t`${source.staleOpenCount} not checked in 14 days`}` : ""}
									{source.closedCount > 0 ? ` · ${t`${source.closedCount} closed`}` : ""}
									{source.consecutiveFailures > 0 ? ` · ${t`${source.consecutiveFailures} failed reads in a row`}` : ""}
									{source.pausedAt ? ` · ${t`paused`}` : ""}
								</p>
								{source.lastRun && (
									<p className="text-[13px]/[18px] text-ink-3">
										{t`Latest attempt ${new Date(source.lastRun.at).toLocaleString(i18n.locale)}: ${outcomeText(source.lastRun.outcome)}`}
										{source.lastRun.reason ? (
											<code className="ms-1 rounded-sm bg-sunken px-1">{source.lastRun.reason}</code>
										) : null}
									</p>
								)}
								{source.last24h.runs > 0 && (
									<p className="text-[13px]/[18px] text-ink-3">
										{t`Last 24 hours: ${source.last24h.runs} reads, ${source.last24h.failures} failed, ${source.last24h.quarantined} not trusted`}
									</p>
								)}
								{coverage.canManageSources && <PauseControl source={source} />}
							</li>
						))}
					</ul>
				)}
			</section>
			<section className="grid gap-1.5">
				<h3 className="font-semibold text-ink">
					<Trans>Sponsor registers</Trans>
				</h3>
				{coverage.registers.length === 0 ? (
					<p className="text-ink-2">
						<Trans>
							No register is imported yet, so "employer on a register" always shows as unknown. Registers will cover
							only the countries that publish one.
						</Trans>
					</p>
				) : (
					<ul className="grid gap-1">
						{coverage.registers.map((register) => (
							<li key={register.market} className="flex justify-between gap-3">
								<span>{countryName(register.market, i18n.locale)}</span>
								<span className="text-ink-3">
									{plural(register.entries, { one: "# employer", other: "# employers" })}
								</span>
							</li>
						))}
					</ul>
				)}
			</section>
			<section className="grid gap-1.5">
				<h3 className="font-semibold text-ink">
					<Trans>LinkedIn and other sites we can't read</Trans>
				</h3>
				<p className="text-ink-2">
					<Trans>
						lol doesn't read LinkedIn, Indeed or similar sites. They don't offer a way for apps like this to search
						their jobs, and scraping them is against their rules.
					</Trans>{" "}
					<Link
						to="/dashboard/career/linkedin"
						className="font-medium text-accent-text underline-offset-2 hover:underline"
					>
						<Trans>What lol can do with LinkedIn</Trans>
					</Link>
				</p>
			</section>
			<section className="grid gap-1.5">
				<h3 className="font-semibold text-ink">
					<Trans>Checking for new listings</Trans>
				</h3>
				<p className="text-ink-2">
					{coverage.schedulerEnabled ? (
						<Trans>A background worker is running and reads approved sources on their own schedule.</Trans>
					) : (
						<Trans>
							No background worker is running in this environment, so nothing is checked on a schedule. Continuous
							checking happens only in a deployed service.
						</Trans>
					)}
				</p>
			</section>
		</div>
	);
}

export function CoverageSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
	const query = useQuery({ ...orpc.discover.coverage.queryOptions({ input: {} }), enabled: open });
	return (
		<Sheet open={open} onOpenChange={onOpenChange}>
			<SheetContent side="right" showCloseButton={false} className="gap-4 overflow-y-auto p-5">
				<div className="flex items-start justify-between gap-3">
					<div className="grid gap-1">
						<SheetTitle className="t-section-title">
							<Trans>What's covered</Trans>
						</SheetTitle>
						<SheetDescription className="text-[13px]/[18px] text-ink-3">
							<Trans>Where listings come from, how fresh they are and what we can't see.</Trans>
						</SheetDescription>
					</div>
					<SheetClose aria-label={t`Close`} render={<Button variant="ghost" size="icon" className="text-ink-2" />}>
						<Icon name="x" />
					</SheetClose>
				</div>
				{query.isPending ? (
					<CareerLoading />
				) : query.isError ? (
					<CareerLoadError onRetry={() => void query.refetch()} />
				) : (
					<Body coverage={query.data} />
				)}
			</SheetContent>
		</Sheet>
	);
}
