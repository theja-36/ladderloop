import { Trans } from "@lingui/react/macro";
import { createFileRoute, Outlet, redirect, useMatch } from "@tanstack/react-router";
import { MarketingLayout } from "@/features/homepage/marketing-layout";

export const Route = createFileRoute("/_home")({
	// The inherited marketing pages still carry upstream copy; unless the operator turns them on
	// (FLAG_ENABLE_MARKETING_PAGES), visitors go straight into the app, which sends signed-out visitors to sign in.
	// The public front page (`/`) is lol's own and is always served; only the inherited pages are gated.
	beforeLoad: ({ context, location }) => {
		if (!context.flags.marketingPages && location.pathname !== "/") throw redirect({ to: "/dashboard", replace: true });
	},
	component: RouteComponent,
});

function RouteComponent() {
	const rootMatch = useMatch({ from: "/_home/", shouldThrow: false });
	const rootMode = rootMatch?.loaderData?.root.status;
	// The homepage ships its own header and skip link; the shared ones are for the other marketing pages.
	const isHomepage = rootMatch !== undefined && (!rootMode || rootMode === "disabled");
	if (!rootMatch)
		return (
			<MarketingLayout>
				<Outlet />
			</MarketingLayout>
		);
	return (
		<>
			{!isHomepage && (
				<a
					href="#main-content"
					className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:inset-s-4 focus-visible:top-4 focus-visible:z-100 focus-visible:rounded-md focus-visible:bg-bg focus-visible:px-4 focus-visible:py-2 focus-visible:text-ink focus-visible:shadow-lg focus-visible:ring-2 focus-visible:ring-outline"
				>
					<Trans>Skip to main content</Trans>
				</a>
			)}
			<Outlet />
		</>
	);
}
