import type { NewDocumentContext } from "@/features/documents/new-document-dialog";
import type { IconName } from "@reactive-resume/ui/components/icon";
import type { ReactElement, ReactNode } from "react";
import { i18n } from "@lingui/core";
import { plural, t } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useHotkey } from "@tanstack/react-hotkeys";
import { useQuery } from "@tanstack/react-query";
import { Link, useMatchRoute, useNavigate, useRouteContext, useRouterState } from "@tanstack/react-router";
import { m } from "motion/react";
import { useCallback, useEffect, useRef } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@reactive-resume/ui/components/avatar";
import { BrandIcon } from "@reactive-resume/ui/components/brand-icon";
import { Icon } from "@reactive-resume/ui/components/icon";
import { ariaShortcut, formatShortcut, Kbd } from "@reactive-resume/ui/components/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@reactive-resume/ui/components/tooltip";
import { useBreakpoint } from "@reactive-resume/ui/hooks/use-breakpoint";
import { APP_NAME } from "@reactive-resume/utils/brand";
import { getInitials } from "@reactive-resume/utils/string";
import { cn } from "@reactive-resume/utils/style";
import { MobileTabPill } from "@/components/layout/mobile-tab-indicator";
import { PhoneHeaderActions } from "@/components/layout/phone-header-actions";
import { useDialogStore } from "@/dialogs/store";
import { GuestBanner } from "@/features/auth/components/guest-banner";
import { useNeedsYouCount } from "@/features/career/needs-you";
import { useCommandPaletteStore } from "@/features/command-palette/store";
import { DocumentLibraryProvider } from "@/features/documents/library-session";
import { shortcutOverlayOpen } from "@/features/keyboard-shortcuts/blocking";
import { LEAD_GROUP } from "@/features/keyboard-shortcuts/groups";
import { useShortcutSettings } from "@/features/keyboard-shortcuts/settings";
import { showKeyboardShortcuts } from "@/features/keyboard-shortcuts/store";
import { needsOnboarding } from "@/features/onboarding/setup";
import { isEditableElementFocused } from "@/features/resume/builder/draft";
import { trashedApplicationsQueryOptions } from "@/features/trash/queries";
import { orpc } from "@/libs/orpc/client";

type NavItem = {
	to:
		| "/dashboard"
		| "/dashboard/discover"
		| "/dashboard/documents"
		| "/dashboard/applications"
		| "/dashboard/autopilot"
		| "/dashboard/career"
		| "/dashboard/trash";
	icon: IconName;
	label: string;
	/** A quiet number at the end of the row. */
	count?: number;
	/** A warn badge instead: something here is waiting for the user. */
	badge?: number;
};

/** The five places (docs/product-v2/design-system.md section 5), then Trash. Counts appear once loaded; a zero shows nothing. */
function useNavItems() {
	const needsYou = useNeedsYouCount();
	const { data: counts } = useQuery(orpc.documents.counts.queryOptions());
	const { data: applicationStats } = useQuery(orpc.applications.stats.queryOptions({}));
	const { data: trashedApplications } = useQuery(trashedApplicationsQueryOptions());
	const { data: autopilot } = useQuery(orpc.autopilot.counts.queryOptions({ input: {} }));
	// What waits for the person: packets ready to approve and items that need an answer.
	const autopilotWaiting = autopilot ? autopilot.ready + autopilot.needsInput : 0;

	const items: NavItem[] = [
		{ to: "/dashboard/discover", icon: "magnifying-glass", label: t`Discover` },
		{
			to: "/dashboard/applications",
			icon: "briefcase",
			label: t`Applications`,
			...(applicationStats
				? {
						count: applicationStats.byStage
							.filter((row) => row.status !== "closed")
							.reduce((total, row) => total + row.count, 0),
					}
				: {}),
		},
		{
			to: "/dashboard/autopilot",
			icon: "lightning",
			label: t`Autopilot`,
			...(autopilotWaiting ? { badge: autopilotWaiting } : {}),
		},
		{
			to: "/dashboard/documents",
			icon: "files",
			label: t`Documents`,
			...(counts ? { count: counts.resume + counts.letter } : {}),
		},
		{ to: "/dashboard", icon: "house-simple", label: t`Today`, ...(needsYou ? { badge: needsYou } : {}) },
		{ to: "/dashboard/career", icon: "compass", label: t`Career` },
	];
	// Always shown; documents and applications share it.
	const trash: NavItem = {
		to: "/dashboard/trash",
		icon: "trash",
		label: t`Trash`,
		count: (counts?.trash ?? 0) + (trashedApplications?.total ?? 0),
	};

	return { items, trash };
}

/** Whether the item is the current page: Today is exact, the others match their section. */
function useIsCurrent() {
	const matchRoute = useMatchRoute();
	return (to: NavItem["to"]) => Boolean(matchRoute({ to, fuzzy: to !== "/dashboard" }));
}

type ApplicationsSearch = {
	q: string;
	view: "list" | "board" | "insights" | "calendar";
	closed: boolean;
	create: boolean;
	applicationId?: string;
};

/**
 * N follows the section: Applications saves a job, Letters starts a letter, and the rest offers every object. The
 * sidebar has no New button; each page owns its one primary action.
 */
function useNewAction() {
	const navigate = useNavigate();
	const matchRoute = useMatchRoute();
	const location = useRouterState({ select: (state) => state.location });
	const openDialog = useDialogStore((state) => state.openDialog);

	const context: NewDocumentContext = matchRoute({ to: "/dashboard/applications", fuzzy: true })
		? "applications"
		: matchRoute({ to: "/dashboard/career", fuzzy: true })
			? "career"
			: new URLSearchParams(location.searchStr).get("type") === "letter"
				? "letters"
				: "documents";

	return useCallback(() => {
		// The application page owns Save job; its one-shot ?create link opens that dialog.
		if (context === "applications") {
			if (location.pathname === "/dashboard/applications") {
				// Keep the current view, search and closed filter when the page is already open.
				void navigate({
					to: "/dashboard/applications",
					search: (previous: ApplicationsSearch) => ({ ...previous, create: true }),
				});
			} else {
				void navigate({ to: "/dashboard/applications", search: { create: true } });
			}
			return;
		}
		openDialog("document.new", context === "documents" ? undefined : { context });
	}, [context, location.pathname, navigate, openDialog]);
}

/**
 * The app shell for every dashboard page: a 248px sidebar at ≥1024, a 64px icon rail at 640–1023 and a 64px tab
 * bar below 640. An application's workspace is full screen on phones, with its own back link and action bar, so it
 * has no tab bar. N opens New anywhere outside a field.
 */
type AppShellProps = { children: ReactNode };

/**
 * An account that has never been through the guided setup is offered it once, from the places people land. Skipping
 * saves a record, so it is never offered again; Career keeps a way back in.
 */
function useWelcomeRedirect() {
	const navigate = useNavigate();
	const pathname = useRouterState({ select: (state) => state.location.pathname });
	const { data: profile } = useQuery(orpc.career.profile.queryOptions());
	const landing = pathname === "/dashboard" || pathname === "/dashboard/discover";
	const offer = landing && needsOnboarding(profile);
	useEffect(() => {
		if (offer) void navigate({ to: "/dashboard/welcome", replace: true });
	}, [offer, navigate]);
}

export function AppShell({ children }: AppShellProps) {
	useWelcomeRedirect();
	const { t } = useLingui();
	const breakpoint = useBreakpoint();
	const openNew = useNewAction();
	const navigate = useNavigate();
	const openDialog = useDialogStore((state) => state.openDialog);
	const pendingNew = useRef<ReturnType<typeof setTimeout> | null>(null);
	const cancelNew = () => {
		if (pendingNew.current !== null) clearTimeout(pendingNew.current);
		pendingNew.current = null;
	};
	useEffect(() => cancelNew, []);
	const characterShortcuts = useShortcutSettings((state) => state.characterShortcuts);
	const matchRoute = useMatchRoute();
	// Queue, Readiness and Email updates are lists beside the pipeline, not one application's full-screen workspace.
	const workspace = matchRoute({ to: "/dashboard/applications/$applicationId/{-$tab}", fuzzy: true });
	const tabs =
		breakpoint === "mobile" &&
		!(
			workspace &&
			!["queue", "readiness", "updates"].includes((workspace as { applicationId?: string }).applicationId ?? "")
		) &&
		!matchRoute({ to: "/dashboard/settings", fuzzy: true });

	useHotkey(
		"N",
		() => {
			if (isEditableElementFocused() || shortcutOverlayOpen()) return;
			cancelNew();
			// Give the explicit N R / N L / N J sequences time to finish before the contextual N action.
			pendingNew.current = setTimeout(() => {
				pendingNew.current = null;
				if (!isEditableElementFocused() && !shortcutOverlayOpen()) openNew();
			}, 600);
		},
		{
			enabled: characterShortcuts,
			meta: {
				name: matchRoute({ to: "/dashboard/applications", fuzzy: true }) ? t`Save a job` : t`New`,
				group: LEAD_GROUP,
			},
		},
	);

	useHotkey(
		["N", "R"],
		() => {
			cancelNew();
			if (!isEditableElementFocused() && !shortcutOverlayOpen()) openDialog("document.new", undefined);
		},
		{ enabled: characterShortcuts, timeout: 600, meta: { name: t`New resume` } },
	);
	useHotkey(
		["N", "L"],
		() => {
			cancelNew();
			if (!isEditableElementFocused() && !shortcutOverlayOpen()) openDialog("document.new", { context: "letters" });
		},
		{ enabled: characterShortcuts, timeout: 600, meta: { name: t`New cover letter` } },
	);
	useHotkey(
		["N", "J"],
		() => {
			cancelNew();
			if (!isEditableElementFocused() && !shortcutOverlayOpen())
				void navigate({ to: "/dashboard/applications", search: { create: true } });
		},
		{ enabled: characterShortcuts, timeout: 600, meta: { name: t`Save a job` } },
	);

	return (
		<div
			className={cn(
				"grid min-h-svh bg-bg",
				breakpoint === "mobile"
					? tabs
						? // The bar's height, for anything a page pins above it.
							"grid-rows-[minmax(0,1fr)_auto] [--app-tabbar:calc(64px+env(safe-area-inset-bottom))]"
						: ""
					: // The media rules below match the breakpoint hook's own, so a window narrowed to phone width drops the
						// sidebar column at once, before React hears the media query change and swaps in the tab bar.
						breakpoint === "tablet"
						? "grid-cols-[64px_minmax(0,1fr)] max-sm:grid-cols-[minmax(0,1fr)]"
						: "grid-cols-[var(--app-sidebar)_minmax(0,1fr)] max-sm:grid-cols-[minmax(0,1fr)]",
			)}
		>
			<a
				href="#main-content"
				className="sr-only rounded-md bg-raised px-4 py-2 text-sm focus-visible:not-sr-only focus-visible:absolute focus-visible:inset-s-2 focus-visible:top-2 focus-visible:z-[100]"
			>
				<Trans>Skip to main content</Trans>
			</a>
			{breakpoint !== "mobile" && (
				<div className="contents max-sm:hidden">{breakpoint === "tablet" ? <Rail /> : <Sidebar />}</div>
			)}
			<main
				id="main-content"
				// Focusable by script, so the skip link moves focus into the content in every browser.
				tabIndex={-1}
				data-design="main"
				className="group/main flex min-w-0 flex-col focus:outline-none"
			>
				<GuestBanner />
				{/* calm: remove once every page with tabs places PhoneHeaderActions in its own header. */}
				{tabs && (
					<PhoneHeaderActions
						fallback
						className="me-1.5 h-12 justify-end group-has-[[data-phone-header-actions=page]]/main:hidden"
					/>
				)}
				<DocumentLibraryProvider>{children}</DocumentLibraryProvider>
			</main>
			{tabs && <MobileTabs />}
		</div>
	);
}

const count = "ms-auto font-mono text-xs font-medium";
const badge =
	"h-[18px] min-w-[18px] rounded-full border border-outline bg-warn px-[5px] text-center font-mono text-[11px] leading-4 font-semibold text-warn-ink";
// Labels may wrap in longer locales; counts keep their own space.
const row =
	"relative isolate flex min-h-10 items-center gap-3 rounded-md px-3 text-start text-[14px]/5 font-medium transition-[background-color,color,scale] duration-quick ease-(--ease-spring) active:scale-[0.98]";
const idle = "text-ink-2 hover:bg-hover hover:text-ink";
// The current place is a yellow sticker chip with an ink outline that slides between rows.
const here = "font-semibold text-on-accent [&_[data-slot=icon]]:text-on-accent";
// The chip itself, shared by every row through one layout id so it glides to the new place.
const chip =
	"absolute inset-0 -z-10 rounded-md border-[1.5px] border-outline bg-accent shadow-[2px_2px_0_var(--sticker)]";

function Sidebar() {
	const { t } = useLingui();
	const { session } = useRouteContext({ from: "/dashboard" });
	const characterShortcuts = useShortcutSettings((state) => state.characterShortcuts);
	const { items, trash } = useNavItems();
	const isCurrent = useIsCurrent();
	const matchRoute = useMatchRoute();
	const openPalette = useCommandPaletteStore((state) => state.setOpen);

	return (
		<nav
			data-design="side"
			aria-label={t`Main`}
			className="sticky top-0 flex h-svh flex-col gap-0.5 overflow-y-auto border-e-[1.5px] border-outline bg-sunken px-3 pt-4 pb-3 [view-transition-name:app-nav]"
		>
			<Link
				to="/"
				className="group/brand mb-4 flex h-10 shrink-0 items-center gap-2.5 px-1.5 font-display text-[21px] leading-6 font-bold tracking-[-0.03em]"
			>
				<BrandIcon
					variant="icon"
					alt=""
					className="size-8 shrink-0 -rotate-6 transition-[rotate,scale] duration-standard ease-(--ease-spring) group-hover/brand:scale-105 group-hover/brand:rotate-3"
				/>
				{APP_NAME}
			</Link>

			<button
				type="button"
				data-design="srch"
				aria-keyshortcuts={ariaShortcut("⌘K")}
				onClick={() => openPalette(true)}
				className="mb-4 flex h-10 shrink-0 items-center gap-2 overflow-hidden rounded-lg border-[1.5px] border-outline bg-raised ps-3 pe-2 text-start text-sm text-ink-3 transition-[color,box-shadow] duration-quick hover:text-ink dark:bg-surface"
			>
				<Icon name="magnifying-glass" size={18} />
				<Trans>Search or jump to…</Trans>
				<Kbd className="ms-auto bg-sunken">{formatShortcut("⌘K")}</Kbd>
			</button>

			{items.map((item) => (
				<NavLink key={item.to} item={item} current={isCurrent(item.to)} />
			))}

			<div className="flex-1" />

			<NavLink item={trash} current={isCurrent(trash.to)} />
			<button
				type="button"
				id="keyboard-shortcuts-trigger"
				aria-keyshortcuts={characterShortcuts ? "?" : undefined}
				onClick={(event) => showKeyboardShortcuts(event.currentTarget)}
				className={cn(row, idle)}
			>
				<Icon name="keyboard" />
				<Trans>Shortcuts</Trans>
				{characterShortcuts && <Kbd>?</Kbd>}
			</button>
			<Link
				to="/dashboard/settings"
				data-design="acct"
				aria-current={matchRoute({ to: "/dashboard/settings", fuzzy: true }) ? "page" : undefined}
				className="group/acct mt-2 flex h-14 items-center gap-3 rounded-lg border-[1.5px] border-outline bg-raised px-2.5 transition-[background-color,box-shadow] duration-quick hover:bg-sunken aria-[current=page]:bg-accent-soft dark:bg-surface"
			>
				<Avatar className="after:hidden">
					<AvatarImage src={session.user.image ?? undefined} alt="" />
					<AvatarFallback className="bg-accent text-on-accent">
						<AccountMark name={session.user.name} guest={!!session.user.isAnonymous} />
					</AvatarFallback>
				</Avatar>
				<span className="flex min-w-0 flex-1 flex-col">
					<span className="truncate text-sm leading-[18px] font-medium">{session.user.name}</span>
					<span className="truncate text-xs leading-4 text-ink-3 group-aria-[current=page]/acct:text-ink-2">
						{session.user.isAnonymous ? <Trans>Not saved to an account</Trans> : <Trans>Settings</Trans>}
					</span>
				</span>
				<Icon name="gear-six" size={18} className="text-ink-3" />
			</Link>
		</nav>
	);
}

/** A guest has no name to draw initials from: the account row shows a person instead (E1). */
function AccountMark({ name, guest }: { name: string; guest: boolean }) {
	return guest ? <Icon name="user" size={18} /> : getInitials(name);
}

function NavLink({ item, current }: { item: NavItem; current: boolean }) {
	return (
		<Link to={item.to} aria-current={current ? "page" : undefined} className={cn(row, current ? here : idle)}>
			{current && (
				<m.span
					layoutId="nav-chip"
					aria-hidden="true"
					className={chip}
					transition={{ type: "spring", bounce: 0.18, duration: 0.45 }}
				/>
			)}
			<Icon name={item.icon} filled={current} size={20} />
			{item.label}
			{item.badge ? (
				// The pill's padding hangs into the row's own padding, so its digit ends on the same edge as the counts.
				<span className={cn(badge, "ms-auto -me-[5px]")}>{i18n.number(item.badge)}</span>
			) : item.count ? (
				<span className={cn(count, !current && "text-ink-3")}>{i18n.number(item.count)}</span>
			) : null}
		</Link>
	);
}

const railButton =
	"relative isolate grid size-11 place-items-center rounded-md transition-[background-color,color,scale] duration-quick ease-enter active:scale-[0.97] aria-[current=page]:border-[1.5px] aria-[current=page]:border-outline aria-[current=page]:bg-accent aria-[current=page]:shadow-[2px_2px_0_var(--sticker)]";

/** Tablets: the same places as icons, with their names (and counts) in tooltips. */
function Rail() {
	const { t } = useLingui();
	const { session } = useRouteContext({ from: "/dashboard" });
	const { items, trash } = useNavItems();
	const isCurrent = useIsCurrent();
	const openPalette = useCommandPaletteStore((state) => state.setOpen);

	const place = (item: NavItem) => {
		const current = isCurrent(item.to);
		return (
			<RailTip
				key={item.to}
				label={item.label}
				icon={item.icon}
				filled={current}
				count={item.count}
				waiting={item.badge}
			>
				<Link
					to={item.to}
					aria-label={
						item.badge
							? t`${item.label}, ${plural(item.badge, { one: "# waiting", other: "# waiting" })}`
							: item.count
								? t`${item.label}, ${plural(item.count, { one: "#", other: "#" })}`
								: item.label
					}
					aria-current={current ? "page" : undefined}
					className={cn(railButton, current ? here : idle)}
				/>
			</RailTip>
		);
	};

	return (
		<nav
			data-design="side"
			aria-label={t`Main`}
			className="sticky top-0 flex h-svh flex-col items-center gap-1 border-e-[1.5px] border-outline bg-sunken pt-4 pb-3 [view-transition-name:app-nav]"
		>
			<Link to="/" aria-label={APP_NAME} className="mb-2 grid size-9 place-items-center rounded-md">
				<BrandIcon variant="icon" alt="" className="size-6" />
			</Link>
			<RailTip label={t`Search or jump to…`} icon="magnifying-glass">
				<button
					type="button"
					data-design="srch"
					aria-label={t`Search or jump to…`}
					onClick={() => openPalette(true)}
					className={cn(railButton, idle, "mb-1")}
				/>
			</RailTip>
			{items.map(place)}
			<div className="flex-1" />
			{place(trash)}
			<RailTip label={t`Shortcuts`} icon="keyboard">
				<button
					type="button"
					id="keyboard-shortcuts-trigger"
					aria-label={t`Shortcuts`}
					onClick={(event) => showKeyboardShortcuts(event.currentTarget)}
					className={cn(railButton, idle)}
				/>
			</RailTip>
			<Tooltip>
				<TooltipTrigger
					render={
						<Link
							to="/dashboard/settings"
							data-design="acct"
							aria-label={t`Settings`}
							className="mt-1 grid size-10 place-items-center rounded-md"
						/>
					}
				>
					<Avatar className="after:hidden">
						<AvatarImage src={session.user.image ?? undefined} alt="" />
						<AvatarFallback className="bg-accent text-on-accent">
							<AccountMark name={session.user.name} guest={!!session.user.isAnonymous} />
						</AvatarFallback>
					</Avatar>
				</TooltipTrigger>
				<TooltipContent side="right">
					<Trans>Settings</Trans>
				</TooltipContent>
			</Tooltip>
		</nav>
	);
}

type RailTipProps = {
	label: string;
	icon: IconName;
	filled?: boolean;
	/** Said in the tooltip after the name. */
	count?: number | undefined;
	/** Drawn on the icon's corner. */
	waiting?: number | undefined;
	children: ReactElement;
};

/** A rail button: its icon inside the given trigger, and its name in a tooltip. */
function RailTip({ label, icon, filled = false, count: value, waiting, children }: RailTipProps) {
	return (
		<Tooltip>
			<TooltipTrigger render={children}>
				<Icon name={icon} filled={filled} />
				{waiting ? <span className={cn(badge, "absolute -end-1 -top-1")}>{i18n.number(waiting)}</span> : null}
			</TooltipTrigger>
			<TooltipContent side="right">
				{label}
				{value ? <span className="ms-2 font-mono text-xs opacity-70">{i18n.number(value)}</span> : null}
			</TooltipContent>
		</Tooltip>
	);
}

/**
 * Phones: Discover · Applications · Documents · Today · Career. Autopilot is under Applications there (its tab in the
 * page switcher). Search and the account are in each page's header.
 */
function MobileTabs() {
	const { t } = useLingui();
	const all = useNavItems().items;
	// Autopilot has no tab of its own here: its waiting count rides on Applications, which is also current on its page.
	const autopilot = all.find((item) => item.to === "/dashboard/autopilot");
	const items = all
		.filter((item) => item.to !== "/dashboard/autopilot")
		.map((item) =>
			item.to === "/dashboard/applications" && autopilot?.badge
				? { ...item, badge: (item.badge ?? 0) + autopilot.badge }
				: item,
		);
	const isCurrentPage = useIsCurrent();
	const isCurrent = (to: NavItem["to"]) =>
		isCurrentPage(to) || (to === "/dashboard/applications" && isCurrentPage("/dashboard/autopilot"));

	return (
		<nav
			aria-label={t`Main`}
			className="sticky bottom-0 z-30 grid min-h-[68px] grid-cols-5 border-t-[1.5px] border-outline bg-surface px-1 pt-1 pb-[env(safe-area-inset-bottom)] [view-transition-name:app-nav]"
		>
			{items.map(({ to, icon, label, badge: waiting }) => {
				const current = isCurrent(to);
				return (
					<Link
						key={to}
						to={to}
						aria-current={current ? "page" : undefined}
						viewTransition={false}
						className={cn(
							"relative flex min-h-[64px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg text-center text-[11px]/[14px] [overflow-wrap:anywhere] transition-[scale] duration-quick ease-enter focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink active:scale-[0.97] min-[400px]:text-xs",
							current ? "font-semibold text-ink" : "font-medium text-ink-2",
						)}
					>
						<span className="relative grid h-8 w-14 place-items-center">
							{current && <MobileTabPill />}
							<Icon name={icon} size={22} filled={current} className="relative" />
							{waiting ? (
								<span className={cn(badge, "absolute end-1.5 -top-0.5 min-w-4")}>{i18n.number(waiting)}</span>
							) : null}
						</span>
						{label}
					</Link>
				);
			})}
		</nav>
	);
}
