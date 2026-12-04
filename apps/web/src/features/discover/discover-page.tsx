import type { ListingQuery, ListingSearchResult, SavedSearchNotify } from "@reactive-resume/schema/listings";
import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Plural, Trans } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { EmptyState } from "@reactive-resume/ui/components/empty-state";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Input } from "@reactive-resume/ui/components/input";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { SegmentedControl, SegmentedControlItem } from "@reactive-resume/ui/components/segmented-control";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@reactive-resume/ui/components/sheet";
import { SwitchRow } from "@reactive-resume/ui/components/switch";
import { useBreakpoint } from "@reactive-resume/ui/hooks/use-breakpoint";
import { cn } from "@reactive-resume/utils/style";
import { CoverageSheet } from "./coverage-sheet";
import { DescribeSearch } from "./describe-search";
import { FilterPanel } from "./filters";
import { activeFilterCount, cleanQuery, describeQuery } from "./format";
import { activeLens, LENS_IDS, lensAvailable, lensLabel, lensQuery, type LensId } from "./lenses";
import { ListingDetail } from "./listing-detail";
import { ResultRow } from "./result-row";
import { Doodle } from "@/components/art/doodle";
import { Page, PageBody, RootHeader } from "@/components/calm/page";
import { SectionNav } from "@/components/calm/section-nav";
import { InstantAlertNote } from "@/features/autopilot/instant-note";
import { useProfile } from "@/features/career/knowledge/preferences";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { useNow } from "@/features/career/shared";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

type Tab = "for-you" | "search" | "saved" | "dismissed" | "applied";
type Sort = "best" | "newest";

/** Opt-in email for saved-search digests. Says plainly what this environment does with a digest. */
export function DigestEmail() {
	const queryClient = useQueryClient();
	const preference = useQuery(orpc.discover.emailPreference.get.queryOptions({ input: {} }));
	const set = useMutation({
		...orpc.discover.emailPreference.set.mutationOptions(),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.discover.emailPreference.key() }),
		onError: (error) => toastError(error, t`Couldn't change this. Try again.`),
	});
	if (!preference.data) return null;
	const { enabled, mode, emailVerified } = preference.data;
	return (
		<div className="grid gap-1.5">
			<SwitchRow
				label={<Trans>Also email me these digests</Trans>}
				description={
					!emailVerified ? (
						<Trans>Verify your email address first. Digests stay in the app until then.</Trans>
					) : mode === "off" ? (
						<Trans>Email delivery isn't switched on in this environment, so digests stay in the app.</Trans>
					) : mode === "outbox" ? (
						<Trans>Review mode: messages are saved to a folder on the server and not sent to anyone.</Trans>
					) : (
						<Trans>
							One email a day at most, only when a saved search has new live listings. Every email has a link that turns
							this off.
						</Trans>
					)
				}
				checked={enabled}
				disabled={set.isPending || (!enabled && !emailVerified)}
				onCheckedChange={(checked) => set.mutate({ enabled: checked })}
			/>
		</div>
	);
}

function SavedSearches({ query, onApply }: { query: ListingQuery; onApply: (query: ListingQuery) => void }) {
	const queryClient = useQueryClient();
	const list = useQuery(orpc.discover.savedSearches.list.queryOptions({ input: {} }));
	const refresh = () => queryClient.invalidateQueries({ queryKey: orpc.discover.savedSearches.key() });
	const create = useMutation({
		...orpc.discover.savedSearches.create.mutationOptions(),
		onSuccess: refresh,
		onError: (error) => toastError(error, t`Couldn't save this search. Try again.`),
	});
	const update = useMutation({
		...orpc.discover.savedSearches.update.mutationOptions(),
		onSuccess: refresh,
		onError: (error) => toastError(error, t`Couldn't update this search. Try again.`),
	});
	const remove = useMutation({
		...orpc.discover.savedSearches.delete.mutationOptions(),
		onSuccess: refresh,
		onError: (error) => toastError(error, t`Couldn't delete this search. Try again.`),
	});
	const [name, setName] = useState("");
	const canSave = name.trim().length > 0 && activeFilterCount(query) > 0;
	return (
		<section className="grid gap-3" aria-labelledby="saved-searches-title">
			<h3 id="saved-searches-title" className="text-sm font-semibold text-ink">
				<Trans>Saved searches</Trans>
			</h3>
			<form
				className="flex gap-2"
				onSubmit={(event) => {
					event.preventDefault();
					if (!canSave) return;
					create.mutate({ name: name.trim(), query: cleanQuery(query), notify: "off" });
					setName("");
				}}
			>
				<Input
					aria-label={t`Name for this search`}
					value={name}
					maxLength={80}
					placeholder={t`Name this search`}
					onChange={(event) => setName(event.target.value)}
				/>
				<Button type="submit" variant="secondary" disabled={!canSave || create.isPending}>
					<Trans>Save</Trans>
				</Button>
			</form>
			{activeFilterCount(query) === 0 && (
				<p className="text-[13px]/[18px] text-ink-3">
					<Trans>Set at least one filter to save a search.</Trans>
				</p>
			)}
			{list.isError ? (
				<CareerLoadError onRetry={() => void list.refetch()} />
			) : list.data && list.data.length > 0 ? (
				<ul className="grid gap-2">
					{list.data.map((search) => (
						<li key={search.id} className="grid gap-1.5 rounded-lg border-[1.5px] border-outline p-3">
							<div className="flex items-center justify-between gap-2">
								<button
									type="button"
									className="min-w-0 text-start text-sm font-medium [overflow-wrap:anywhere] text-ink hover:underline"
									onClick={() => onApply(search.query)}
								>
									{search.name}
								</button>
								{search.pausedAt && (
									<Badge variant="neutral">
										<Trans>Paused</Trans>
									</Badge>
								)}
							</div>
							<div className="flex flex-wrap items-center gap-2">
								<label className="sr-only" htmlFor={`notify-${search.id}`}>
									<Trans>Digest for {search.name}</Trans>
								</label>
								<NativeSelect
									id={`notify-${search.id}`}
									className="h-8 text-[13px]"
									value={search.notify}
									onChange={(event) =>
										update.mutate({ id: search.id, notify: event.target.value as SavedSearchNotify })
									}
								>
									<option value="off">{t`No digest`}</option>
									<option value="instant">{t`Instant alert`}</option>
									<option value="daily">{t`Daily digest`}</option>
									<option value="weekly">{t`Weekly digest`}</option>
								</NativeSelect>
								<Button
									variant="ghost"
									size="sm"
									onClick={() => update.mutate({ id: search.id, paused: !search.pausedAt })}
								>
									{search.pausedAt ? <Trans>Resume</Trans> : <Trans>Pause</Trans>}
								</Button>
								<Button variant="ghost" size="sm" onClick={() => remove.mutate({ id: search.id })}>
									<Trans>Delete</Trans>
								</Button>
							</div>
						</li>
					))}
				</ul>
			) : (
				<p className="text-[13px]/[18px] text-ink-3">
					<Trans>Nothing saved yet.</Trans>
				</p>
			)}
			<p className="text-[13px]/[18px] text-ink-3">
				<Trans>Digests are written for you inside the app when something new matches.</Trans>
			</p>
			<InstantAlertNote />
			<DigestEmail />
		</section>
	);
}

/** Employers the person follows or hides. Private; each can be cleared here. */
export function EmployerPreferences() {
	const queryClient = useQueryClient();
	const list = useQuery(orpc.discover.employerPreferences.list.queryOptions({ input: {} }));
	const clear = useMutation({
		...orpc.discover.employerPreferences.clear.mutationOptions(),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.discover.key() }),
		onError: (error) => toastError(error, t`Couldn't change this. Try again.`),
	});
	if (!list.data || list.data.length === 0) return null;
	return (
		<section className="grid gap-2" aria-labelledby="employer-prefs-title">
			<h3 id="employer-prefs-title" className="text-sm font-semibold text-ink">
				<Trans>Employers you follow or hide</Trans>
			</h3>
			<ul className="grid gap-1.5">
				{list.data.map((entry) => (
					<li key={entry.employerNorm} className="flex items-center justify-between gap-2 text-sm">
						<span className="min-w-0 [overflow-wrap:anywhere] text-ink">
							{entry.label} <span className="text-ink-3">{entry.kind === "follow" ? t`(following)` : t`(hidden)`}</span>
						</span>
						<Button
							variant="ghost"
							size="sm"
							disabled={clear.isPending}
							onClick={() => clear.mutate({ employerNorm: entry.employerNorm })}
						>
							<Trans>Clear</Trans>
						</Button>
					</li>
				))}
			</ul>
		</section>
	);
}

/** Shown beside the list when nothing is selected, so the layout never looks empty and the freshness rules are stated once. */
function DetailPlaceholder() {
	return (
		<div className="grid gap-3 rounded-2xl border-[1.5px] border-outline bg-surface/70 p-6 text-sm/6 text-ink-2">
			<Doodle name="magnifier" width={88} className="-mt-1 mb-1 -rotate-6" />
			<p className="t-section-title">
				<Trans>Pick a listing</Trans>
			</p>
			<p>
				<Trans>
					You'll see which of your criteria it meets, which it misses and what it doesn't say, the pay exactly as
					published, what it and public registers say about visa sponsorship, and where it came from.
				</Trans>
			</p>
			<p className="text-[13px]/[18px] text-ink-3">
				<Trans>
					Every listing shows its source, when it was first seen and when it was last checked. There are no match scores
					and no guessed applicant counts.
				</Trans>
			</p>
		</div>
	);
}

function Results({
	data,
	tab,
	selectedId,
	onSelect,
	onOpenCoverage,
	onPage,
	locale,
	now,
}: {
	data: ListingSearchResult;
	tab: Tab;
	selectedId: string | null;
	onSelect: (id: string) => void;
	onOpenCoverage: () => void;
	onPage: (page: number) => void;
	locale: string;
	now: Date;
}) {
	if (data.items.length === 0) {
		const noCoverage = data.visibleOpenCount === 0;
		const personal = tab === "saved" || tab === "dismissed" || tab === "applied";
		return (
			<EmptyState
				art={
					<Doodle
						name={
							personal
								? tab === "saved"
									? "paperclip"
									: tab === "applied"
										? "plane"
										: "eraser"
								: noCoverage
									? "globe"
									: "magnifier"
						}
						width={personal ? 112 : 96}
					/>
				}
				title={
					personal
						? tab === "saved"
							? t`Nothing saved yet`
							: tab === "dismissed"
								? t`Nothing set aside`
								: t`Nothing marked as applied`
						: noCoverage
							? t`No listings to search yet`
							: t`Nothing matches right now`
				}
				description={
					personal
						? t`Listings you ${tab === "saved" ? "save" : tab === "dismissed" ? "set aside" : "mark as applied"} will appear here.`
						: noCoverage
							? t`No job source is switched on in this environment, so the workspace holds no listings. That is a coverage gap, not a sign that nothing is out there.`
							: data.hiddenByUnknowns > 0
								? t`${data.hiddenByUnknowns} listings are hidden because they don't say something you filtered on. You can keep them in view from the filters.`
								: t`Try fewer filters, or check what's covered.`
				}
				action={
					personal ? undefined : (
						<Button variant="secondary" onClick={onOpenCoverage}>
							<Trans>See what's covered</Trans>
						</Button>
					)
				}
			/>
		);
	}
	const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
	return (
		<div className="grid gap-3">
			<ul data-stagger className="grid gap-3" aria-label={t`Listings`}>
				{data.items.map((listing) => (
					<ResultRow
						key={listing.id}
						listing={listing}
						selected={selectedId === listing.id}
						onOpen={() => onSelect(listing.id)}
						locale={locale}
						now={now}
					/>
				))}
			</ul>
			{pages > 1 && (
				<nav className="flex items-center justify-between gap-3" aria-label={t`Pages`}>
					<Button variant="ghost" size="sm" onClick={() => onPage(data.page - 1)} disabled={data.page === 0}>
						<Icon name="arrow-left" />
						<Trans>Previous</Trans>
					</Button>
					<span className="text-[13px] text-ink-3">{t`Page ${data.page + 1} of ${pages}`}</span>
					<Button variant="ghost" size="sm" onClick={() => onPage(data.page + 1)} disabled={data.page + 1 >= pages}>
						<Trans>Next</Trans>
						<Icon name="arrow-right" />
					</Button>
				</nav>
			)}
		</div>
	);
}

export function DiscoverPage() {
	const { i18n } = useLingui();
	const now = useNow();
	const queryClient = useQueryClient();
	const breakpoint = useBreakpoint();
	const wide = breakpoint === "wide";
	const desktop = wide || breakpoint === "desktop";
	const { profile } = useProfile();
	const [tab, setTab] = useState<Tab>("for-you");
	const [query, setQuery] = useState<ListingQuery>({});
	const [sort, setSort] = useState<Sort>("best");
	const [page, setPage] = useState(0);
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [filtersOpen, setFiltersOpen] = useState(false);
	const [coverageOpen, setCoverageOpen] = useState(false);
	const [text, setText] = useState("");
	const defaultPolicy = profile?.unknownsPolicy ?? "include";

	const input = { tab, query: cleanQuery(query), sort, page };
	const results = useQuery({
		...orpc.discover.search.queryOptions({ input }),
		placeholderData: (previous) => previous,
	});
	const items = results.data?.items;
	const selected = items?.find((item) => item.id === selectedId) ?? null;

	// Moving off Discover marks the visit, so "new" means new since this look.
	const visit = useMutation(orpc.discover.markVisit.mutationOptions());
	const visitRef = useRef(visit.mutate);
	useEffect(() => {
		visitRef.current = visit.mutate;
	});
	useEffect(
		() => () => {
			visitRef.current(
				{},
				{
					onSuccess: () => void queryClient.invalidateQueries({ queryKey: orpc.discover.key() }),
				},
			);
		},
		[queryClient],
	);

	const change = (next: ListingQuery) => {
		setQuery(next);
		setPage(0);
	};
	const count = activeFilterCount(query);
	const filters = (
		<FilterPanel query={query} onChange={change} onClear={() => change({})} defaultPolicy={defaultPolicy} />
	);
	const result = results.data;
	const lastVisitAt = result?.lastVisitAt ?? null;
	const lens = activeLens(query, lastVisitAt);
	const chooseLens = (id: LensId) => {
		// A lens replaces only the criteria a lens can set; a typed search and other filters are kept.
		const next: ListingQuery = { ...query };
		for (const key of ["kind", "experienceLevel", "arrangements", "deadlineWithinDays", "newSince"] as const)
			delete next[key];
		change({ ...next, ...lensQuery(id, lastVisitAt) });
	};
	// The search box commits a moment after typing stops, so keystrokes are not requests.
	useEffect(() => {
		const handle = setTimeout(() => {
			const value = text.trim() || undefined;
			if (value !== query.q) change({ ...query, q: value });
		}, 350);
		return () => clearTimeout(handle);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [text]);
	const personal = tab === "saved" || tab === "dismissed" || tab === "applied";

	return (
		<Page>
			<PageBody className="max-w-none">
				<SectionNav section="discover" />
				<RootHeader
					art={<Doodle name="globe" width={56} />}
					title={<Trans>Discover</Trans>}
					subtitle={
						result ? (
							<span aria-live="polite">
								<Plural value={result.total} one="# listing" other="# listings" />
								{result.newSinceVisit > 0 && (
									<>
										{" · "}
										<Trans>{result.newSinceVisit} new since your last visit</Trans>
									</>
								)}
							</span>
						) : undefined
					}
					actions={
						<>
							<Button variant="ghost" onClick={() => setCoverageOpen(true)}>
								<Icon name="globe-hemisphere-west" />
								<Trans>What's covered</Trans>
							</Button>
						</>
					}
				/>

				{result?.hasSample && (
					<p role="note" className="mt-4 rounded-lg bg-sample-soft px-4 py-3 text-sm/5 text-sample-text">
						<Trans>
							You're looking at sample listings made up for review. Real employers, pay and links are not shown here
							until a job source is approved and switched on.
						</Trans>
					</p>
				)}
				{profile && !profile.onboarding && (
					<p className="mt-4 text-sm text-ink-2">
						<Trans>Tell us what you're looking for to get matches that fit.</Trans>{" "}
						<Link to="/dashboard/welcome" className="font-medium text-accent-text underline-offset-2 hover:underline">
							<Trans>Set up your search</Trans>
						</Link>
					</p>
				)}

				<div className="flex flex-wrap items-center justify-between gap-3 pt-5">
					<SegmentedControl
						className="max-w-full"
						aria-label={t`Which listings`}
						value={tab}
						onValueChange={(value) => {
							setTab(value as Tab);
							setPage(0);
							setSelectedId(null);
						}}
					>
						<SegmentedControlItem value="for-you">
							<Trans>For you</Trans>
						</SegmentedControlItem>
						<SegmentedControlItem value="search">
							<Trans>Search</Trans>
						</SegmentedControlItem>
						<SegmentedControlItem value="saved">
							<Trans>Saved</Trans>
						</SegmentedControlItem>
						<SegmentedControlItem value="applied">
							<Trans>Applied</Trans>
						</SegmentedControlItem>
						<SegmentedControlItem value="dismissed">
							<Trans>Set aside</Trans>
						</SegmentedControlItem>
					</SegmentedControl>
					<div className="flex items-center gap-2 text-[13px] text-ink-2">
						<label htmlFor="discover-sort">
							<Trans>Sort</Trans>
						</label>
						<NativeSelect
							id="discover-sort"
							className="h-8 w-auto text-[13px]"
							value={sort}
							onChange={(event) => {
								setSort(event.target.value as Sort);
								setPage(0);
							}}
						>
							<option value="best">{t`Most criteria met`}</option>
							<option value="newest">{t`Newest first`}</option>
						</NativeSelect>
					</div>
				</div>

				{!personal && (
					<div className="grid gap-3 pt-4">
						<div className="flex flex-wrap items-center gap-2">
							<div className="relative max-w-xl min-w-56 flex-1">
								<Icon
									name="magnifying-glass"
									size={16}
									className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-3"
								/>
								<Input
									aria-label={t`Search words`}
									type="search"
									className="ps-9"
									placeholder={t`Search jobs`}
									value={text}
									maxLength={200}
									onChange={(event) => setText(event.target.value)}
								/>
							</div>
							<Button variant="secondary" onClick={() => setFiltersOpen(true)}>
								<Icon name="sliders-horizontal" />
								<Trans>Filters</Trans>
								{count > 0 && <Badge variant="accent">{count}</Badge>}
							</Button>
							{count > 0 && (
								<Button
									variant="ghost"
									size="sm"
									onClick={() => {
										setText("");
										change({});
									}}
								>
									<Trans>Clear filters</Trans>
								</Button>
							)}
						</div>
						<DescribeSearch
							query={query}
							onApply={(next) => {
								// The typed search box would otherwise write its words back over the filters.
								setText(next.q ?? "");
								change(next);
								setTab("search");
							}}
						/>
						<div role="group" aria-label={t`Quick views`} className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
							{LENS_IDS.map((id) => {
								const available = lensAvailable(id, lastVisitAt);
								return (
									<button
										key={id}
										type="button"
										aria-pressed={lens === id}
										disabled={!available}
										title={
											available
												? undefined
												: t`Available after your next visit, once there is a last visit to measure from.`
										}
										onClick={() => chooseLens(id)}
										className={cn(
											"h-8 shrink-0 rounded-full border px-3 text-[13px] font-medium whitespace-nowrap transition-colors duration-(--d1) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-50",
											lens === id
												? "border-outline bg-accent-soft text-accent-text"
												: "border-line bg-surface text-ink-2 hover:border-line-2 hover:text-ink",
										)}
									>
										{lensLabel(id)}
										{id === "new" && result && result.newSinceVisit > 0 ? ` · ${result.newSinceVisit}` : ""}
									</button>
								);
							})}
						</div>
						{tab === "for-you" && (
							<div className="grid gap-1 text-[13px]/[18px] text-ink-3">
								<p>
									<Trans>
										Built from what you told us in your search setup. Nothing here is guessed from your resume.
									</Trans>
								</p>
								{result &&
									(describeQuery(result.appliedQuery, i18n.locale).length > 0 ? (
										<p>
											<Trans>Matching on:</Trans> {describeQuery(result.appliedQuery, i18n.locale).join(" · ")}{" "}
											<Link
												to="/dashboard/welcome"
												className="font-medium text-accent-text underline-offset-2 hover:underline"
											>
												<Trans>Change in setup</Trans>
											</Link>
										</p>
									) : (
										<p>
											<Trans>You haven't set any criteria yet, so this shows everything.</Trans>{" "}
											<Link
												to="/dashboard/welcome"
												className="font-medium text-accent-text underline-offset-2 hover:underline"
											>
												<Trans>Set up your search</Trans>
											</Link>
										</p>
									))}
							</div>
						)}
					</div>
				)}

				<div className={cn("grid items-start gap-6 pt-4", wide && "xl:grid-cols-[minmax(0,44rem)_minmax(0,1fr)]")}>
					<section className="min-w-0" aria-label={t`Results`}>
						{results.isPending ? (
							<CareerLoading />
						) : results.isError ? (
							<CareerLoadError onRetry={() => void results.refetch()} />
						) : (
							<>
								{result && result.hiddenByUnknowns > 0 && result.items.length > 0 && (
									<p className="pb-3 text-[13px]/[18px] text-ink-3">
										<Trans>
											{result.hiddenByUnknowns} more are hidden because they don't say something you filtered on.
										</Trans>
									</p>
								)}
								{result && (
									<Results
										data={result}
										tab={tab}
										selectedId={selectedId}
										onSelect={setSelectedId}
										onOpenCoverage={() => setCoverageOpen(true)}
										onPage={setPage}
										locale={i18n.locale}
										now={now}
									/>
								)}
							</>
						)}
					</section>

					{wide && (
						<aside className="sticky top-4 max-h-[calc(100vh-8rem)] overflow-y-auto" aria-label={t`Listing details`}>
							{selected ? (
								<div className="rounded-xl border-[1.5px] border-outline bg-raised p-5">
									<ListingDetail listing={selected} />
								</div>
							) : (
								<DetailPlaceholder />
							)}
						</aside>
					)}
				</div>

				<Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
					<SheetContent
						side={desktop ? "right" : "bottom"}
						showCloseButton={false}
						className="max-h-[92vh] gap-5 overflow-y-auto p-5 sm:max-w-md"
					>
						<div className="flex items-start justify-between gap-3">
							<SheetTitle className="t-section-title">
								<Trans>Filters</Trans>
							</SheetTitle>
							<SheetClose aria-label={t`Close`} render={<Button variant="ghost" size="icon" className="text-ink-2" />}>
								<Icon name="x" />
							</SheetClose>
						</div>
						<SheetDescription className="sr-only">
							<Trans>Narrow the listings by what you care about.</Trans>
						</SheetDescription>
						{filters}
						<SavedSearches
							query={query}
							onApply={(saved) => {
								setTab("search");
								change(saved);
								setFiltersOpen(false);
							}}
						/>
						<EmployerPreferences />
					</SheetContent>
				</Sheet>

				<Sheet
					open={Boolean(selected) && !wide}
					onOpenChange={(open) => {
						if (!open) setSelectedId(null);
					}}
				>
					<SheetContent
						side={desktop ? "right" : "bottom"}
						showCloseButton={false}
						className="max-h-[92vh] gap-3 overflow-y-auto p-5"
					>
						<SheetTitle className="sr-only">{selected?.title ?? t`Listing details`}</SheetTitle>
						<SheetDescription className="sr-only">
							<Trans>Details, evidence and actions for this listing.</Trans>
						</SheetDescription>
						{selected && <ListingDetail listing={selected} onClose={() => setSelectedId(null)} />}
					</SheetContent>
				</Sheet>

				<CoverageSheet open={coverageOpen} onOpenChange={setCoverageOpen} />
			</PageBody>
		</Page>
	);
}
