import type { IconName } from "@reactive-resume/ui/components/icon";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { createFileRoute, Link, Outlet, retainSearchParams, useRouterState } from "@tanstack/react-router";
import { m } from "motion/react";
import { Fragment } from "react";
import z from "zod";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { cn } from "@reactive-resume/utils/style";
import { Doodle } from "@/components/art/doodle";
import { Page, PageBody, RootHeader } from "@/components/calm/page";
import { SectionRail, SectionRailItem } from "@/components/calm/section-rail";
import { PageHeader } from "@/components/layout/page-header";
import { getProjectLinks } from "@/features/settings/project-links";
import { popTransition } from "@/features/settings/root";
import { useSignOut } from "@/features/user/sign-out";
import { authClient } from "@/libs/auth/client";
import { getPageTitle } from "@/libs/seo";

type Section = {
	to:
		| "/dashboard/settings/account"
		| "/dashboard/settings/profile"
		| "/dashboard/settings/preferences"
		| "/dashboard/settings/alerts"
		| "/dashboard/settings/ai"
		| "/dashboard/settings/plan"
		| "/dashboard/settings/developer"
		| "/dashboard/settings/sources"
		| "/dashboard/settings/registers"
		| "/dashboard/settings/operators"
		| "/dashboard/settings/bans"
		| "/dashboard/settings/audit";
	icon: IconName;
	label: () => string;
	/** Shown only to operator accounts; the server refuses everyone else anyway. */
	operator?: true;
};

const SECTIONS: Section[] = [
	{ to: "/dashboard/settings/account", icon: "user", label: () => t`Account` },
	{ to: "/dashboard/settings/profile", icon: "identification-card", label: () => t`Application profile` },
	{ to: "/dashboard/settings/preferences", icon: "sliders-horizontal", label: () => t`Preferences` },
	{ to: "/dashboard/settings/alerts", icon: "bell", label: () => t`Alerts` },
	{ to: "/dashboard/settings/ai", icon: "sparkle", label: () => t`AI` },
	{ to: "/dashboard/settings/plan", icon: "identification-card", label: () => t`Plan` },
	{ to: "/dashboard/settings/developer", icon: "code", label: () => t`Developer` },
	{ to: "/dashboard/settings/sources", icon: "shield-check", label: () => t`Job sources`, operator: true },
	{ to: "/dashboard/settings/registers", icon: "list-checks", label: () => t`Sponsor registers`, operator: true },
	{ to: "/dashboard/settings/operators", icon: "user-gear", label: () => t`Operators`, operator: true },
	{ to: "/dashboard/settings/bans", icon: "prohibit", label: () => t`Banned accounts`, operator: true },
	{ to: "/dashboard/settings/audit", icon: "clock-counter-clockwise", label: () => t`Audit log`, operator: true },
];

export const Route = createFileRoute("/dashboard/settings")({
	head: () => ({ meta: [{ title: getPageTitle(t`Settings`) }] }),
	validateSearch: z.object({ forAccount: z.string().min(1).max(200).optional() }),
	search: { middlewares: [retainSearchParams(["forAccount"])] },
	component: RouteComponent,
});

function RouteComponent() {
	const location = useRouterState({ select: (state) => state.location });
	const pathname = location.pathname;
	const { forAccount } = Route.useSearch();
	const { session } = Route.useRouteContext();
	const { data: browserSession, error } = authClient.useSession();
	const signOut = useSignOut();

	const matchesAccount =
		!forAccount || (!error && forAccount === session.user.id && forAccount === browserSession?.user.id);
	const isRoot = pathname.replace(/\/$/, "") === "/dashboard/settings";
	const isOperator = (session.user as { role?: string | null }).role === "admin";

	return (
		<Page>
			<PageBody className="sm:pb-0">
				{/* Phones open the root list, which has its own title, and each section has a Back link. */}
				<RootHeader
					art={<Doodle name="curve" width={64} />}
					title={<Trans>Settings</Trans>}
					className="max-sm:hidden"
				/>
				<div className="grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-4 sm:mt-5 sm:grid-cols-[200px_minmax(0,1fr)] sm:items-start">
					<div className="flex flex-col [view-transition-name:settings-nav] max-sm:hidden lg:sticky lg:top-7">
						{/* A friendly rail: the current section sits on a raised paper chip that slides between rows, its icon
						    filled and coral, as in the app's sidebar. */}
						<SectionRail aria-label={t`Settings sections`} className="gap-0.5 rounded-2xl">
							{SECTIONS.filter((section) => !section.operator || isOperator).map((section) => {
								const current = pathname.startsWith(section.to);
								return (
									<SectionRailItem
										key={section.to}
										to={section.to}
										className={cn(
											"isolate min-h-11 rounded-xl px-3 transition-[color,scale] duration-(--d1) ease-(--ease) active:scale-[0.98] aria-[current=page]:bg-transparent aria-[current=page]:shadow-none",
											current && "hover:bg-transparent",
										)}
									>
										{current && (
											<m.span
												layoutId="settings-chip"
												aria-hidden="true"
												className="absolute inset-0 -z-10 rounded-xl border-[1.5px] border-outline bg-accent shadow-[2px_2px_0_var(--sticker)]"
												transition={{ type: "spring", bounce: 0.18, duration: 0.42 }}
											/>
										)}
										<Icon name={section.icon} filled={current} className={current ? "text-on-accent" : "text-ink-3"} />
										{section.label()}
									</SectionRailItem>
								);
							})}
						</SectionRail>
						<div className="mx-3 my-4 h-px bg-line max-lg:hidden" />
						{/* Sign out left the account menu for here; phones have it on the Settings root. */}
						<button
							type="button"
							onClick={() => void signOut()}
							className="flex h-11 items-center gap-3 rounded-xl px-3 text-start text-sm font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink max-lg:hidden"
						>
							<Icon name="sign-out" className="text-ink-3" />
							<Trans>Sign out</Trans>
						</button>
					</div>

					{/* The column reaches the window's foot, so the about line sits there on a short page (`.about`). */}
					<div className="flex min-w-0 flex-col sm:min-h-[calc(100svh-92px)]">
						{!isRoot && (
							<Link
								to="/dashboard/settings"
								viewTransition={popTransition}
								className="mb-4 inline-flex h-9 items-center gap-1 text-sm text-ink-2 sm:hidden"
							>
								<Icon name="caret-left" size={20} />
								<Trans>Settings</Trans>
							</Link>
						)}
						<div data-enter className="grid max-w-[704px] grid-cols-[minmax(0,1fr)] gap-8 sm:mb-8">
							{matchesAccount ? (
								<Outlet />
							) : (
								<>
									<PageHeader title={<Trans>Account</Trans>} />
									<p role="alert">
										<Trans>Sign in with the account that opened these settings.</Trans>
									</p>
									<Button
										render={<Link to="/auth/login" search={{ reauthenticate: true, callbackURL: location.href }} />}
									>
										<Trans>Sign in again</Trans>
									</Button>
								</>
							)}
						</div>
						<footer className="mt-auto flex max-w-[704px] flex-wrap justify-between gap-4 border-t border-line pt-3 pb-[22px] text-[13px]/[18px] text-ink-2 max-sm:hidden">
							<p className="text-ink-3">
								<Trans>
									{appName} {__APP_VERSION__}
								</Trans>
							</p>
							<p className="text-ink-3">
								{getProjectLinks().map((link, index) => (
									<Fragment key={link.href}>
										{index > 0 && " · "}
										<a
											className="text-ink-2 underline decoration-line-2 underline-offset-3"
											href={link.href}
											target="_blank"
											rel="noopener noreferrer"
										>
											{link.label}
										</a>
									</Fragment>
								))}
							</p>
						</footer>
					</div>
				</div>
			</PageBody>
		</Page>
	);
}
