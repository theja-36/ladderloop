import type { ErrorComponentProps } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { BrandIcon } from "@reactive-resume/ui/components/brand-icon";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Doodle } from "@/components/art/doodle";
import { isRateLimited } from "@/libs/auth/session";

/**
 * What went wrong and a way to try again. It brings its own I18nProvider, because it also stands in when the root
 * layout is gone or never mounted. The error itself goes to the console only, never onto the page.
 */
export function ErrorNotice({ error, children }: { error: unknown; children?: ReactNode }) {
	useEffect(() => {
		console.error(error);
	}, [error]);

	// A rate limit passes on its own, so it says to wait; reloading at once would only be refused again.
	const rateLimited = isRateLimited(error);

	return (
		<I18nProvider i18n={i18n}>
			<div className="mx-auto flex h-svh max-w-md flex-col items-center justify-center gap-y-4 px-4">
				<BrandIcon variant="icon" className="size-10 -rotate-6" />
				{/* A little slip on the desk: the eraser after a mistake, the jar while it fills back up. */}
				<Doodle
					name={rateLimited ? "jar" : "eraser"}
					width={rateLimited ? 110 : 140}
					eager
					motion="land"
					className="my-2"
				/>

				<h1 className="text-center t-page-title text-balance">
					{rateLimited ? <Trans>Too many requests</Trans> : <Trans>This page didn't load</Trans>}
				</h1>
				<p className="text-center t-body text-ink-2">
					{rateLimited ? <Trans>Wait a minute, then try again.</Trans> : <Trans>Reload to try again.</Trans>}
				</p>

				<div className="mt-2 flex flex-wrap items-center justify-center gap-2">
					<Button onClick={() => window.location.reload()}>
						<Icon name="arrow-clockwise" size={16} />
						{rateLimited ? <Trans>Try again</Trans> : <Trans>Reload</Trans>}
					</Button>

					{children}
				</div>
			</div>
		</I18nProvider>
	);
}

/**
 * The router's error screen. An error outside every page (a dialog, the command palette) replaces the root layout,
 * I18nProvider included, so the notice brings its own; otherwise it would fail too and leave the router's raw fallback.
 */
export function ErrorScreen({ error }: ErrorComponentProps) {
	return (
		<ErrorNotice error={error}>
			<Link to="/dashboard" className={buttonVariants({ variant: "secondary" })}>
				<Trans>Go to Today</Trans>
			</Link>
		</ErrorNotice>
	);
}
