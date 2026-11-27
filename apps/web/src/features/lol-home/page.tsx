import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { buttonVariants } from "@reactive-resume/ui/components/button";
import { APP_NAME as appName, BRAND_MARK_PATH } from "@reactive-resume/utils/brand";
import { cn } from "@reactive-resume/utils/style";

/**
 * lol's own public page (D-018, D-025). It says only what the product does today: nothing about pricing, nothing that
 * promises a job, an interview or an application-tracking-system result, and no job feed it doesn't have. Plain
 * server-independent markup, so it works without scripts and reads in any theme.
 */
export function LolHome({ canSignUp = true }: { canSignUp?: boolean }) {
	return (
		<div className="min-h-dvh bg-bg font-ui text-ink">
			<a
				href="#main"
				className="fixed start-4 top-2.5 z-50 -translate-y-[160%] rounded-md bg-ink px-3.5 py-2.5 text-sm font-semibold text-bg transition-transform focus:translate-y-0"
			>
				<Trans>Skip to content</Trans>
			</a>
			<header className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
				<Link to="/" className="flex items-center gap-2 text-lg font-semibold" aria-label={appName}>
					<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
						<path d={BRAND_MARK_PATH} />
					</svg>
					{appName}
				</Link>
				<nav aria-label="Account" className="flex items-center gap-2">
					<Link to="/auth/login" className={cn(buttonVariants({ variant: "ghost" }))}>
						<Trans>Sign in</Trans>
					</Link>
					{canSignUp && (
						<Link to="/auth/register" className={cn(buttonVariants({ variant: "primary" }))}>
							<Trans>Create an account</Trans>
						</Link>
					)}
				</nav>
			</header>

			<main id="main" className="mx-auto grid max-w-5xl gap-16 px-4 pt-10 pb-20 sm:px-6 sm:pt-16">
				<section className="grid gap-5" aria-labelledby="lol-hero">
					<h1 id="lol-hero" className="max-w-3xl text-4xl/tight font-semibold text-balance sm:text-5xl/tight">
						<Trans>Your job search, in one place you control</Trans>
					</h1>
					<p className="max-w-2xl text-lg/7 text-ink-2">
						<Trans>
							Keep one profile, write resumes and cover letters you can stand behind, save the jobs and internships you
							find, and follow each application from saved to outcome.
						</Trans>
					</p>
					<div className="flex flex-wrap gap-3">
						{canSignUp ? (
							<Link to="/auth/register" className={cn(buttonVariants({ variant: "primary", size: "lg" }))}>
								<Trans>Get started</Trans>
							</Link>
						) : null}
						<Link to="/auth/login" className={cn(buttonVariants({ variant: "secondary", size: "lg" }))}>
							<Trans>Sign in</Trans>
						</Link>
					</div>
				</section>

				<section className="grid gap-6" aria-labelledby="lol-does">
					<h2 id="lol-does" className="text-2xl font-semibold">
						<Trans>What you can do today</Trans>
					</h2>
					<ul className="grid gap-4 sm:grid-cols-2">
						{[
							{
								title: <Trans>Write and keep resumes</Trans>,
								body: (
									<Trans>
										Edit beside a live page, keep versions, and export to PDF or Word. What you sent with an application
										stays exactly as it was.
									</Trans>
								),
							},
							{
								title: <Trans>Save jobs and internships</Trans>,
								body: (
									<Trans>
										Paste a posting or type the details. Anything the posting doesn't say stays "not stated", and a link
										you save is only a reference.
									</Trans>
								),
							},
							{
								title: <Trans>Track every application</Trans>,
								body: (
									<Trans>
										Stages, deadlines, follow-ups and notes in one record, with the resume and letter you sent.
									</Trans>
								),
							},
							{
								title: <Trans>Prepare and compare</Trans>,
								body: (
									<Trans>
										Prepare for interviews, and keep offers with their own currency and pay period, never converted
										behind your back.
									</Trans>
								),
							},
						].map((item, index) => (
							<li key={index} className="rounded-lg border border-line bg-raised p-5">
								<h3 className="text-base font-semibold">{item.title}</h3>
								<p className="mt-1.5 text-sm/6 text-ink-2">{item.body}</p>
							</li>
						))}
					</ul>
				</section>

				<section className="grid gap-4" aria-labelledby="lol-rules">
					<h2 id="lol-rules" className="text-2xl font-semibold">
						<Trans>How it behaves</Trans>
					</h2>
					<ul className="grid gap-3 text-ink-2">
						<li>
							<Trans>
								<strong className="text-ink">Suggestions are proposals.</strong> If you connect an AI provider, its
								edits show before and after, and nothing changes until you accept it. lol does not invent experience,
								dates or qualifications for you.
							</Trans>
						</li>
						<li>
							<Trans>
								<strong className="text-ink">You apply, not lol.</strong> It never sends an application for you; you
								apply on the employer's site and record it here.
							</Trans>
						</li>
						<li>
							<Trans>
								<strong className="text-ink">Your countries stay separate.</strong> Where you live, where you want to
								work, your language and your time zone are different settings.
							</Trans>
						</li>
					</ul>
				</section>

				<section className="grid gap-3 rounded-lg border border-line bg-sunken p-5" aria-labelledby="lol-limits">
					<h2 id="lol-limits" className="text-xl font-semibold">
						<Trans>What lol doesn't do</Trans>
					</h2>
					<p className="text-sm/6 text-ink-2">
						<Trans>
							It cannot promise a job, an interview or that any applicant tracking system will accept a resume. It does
							not have automatic job feeds yet, so no country is listed as covered: you add the jobs you find. Check
							each employer's own application page before you apply.
						</Trans>
					</p>
				</section>
			</main>

			<footer className="border-t border-line">
				<p className="mx-auto max-w-5xl px-4 py-6 text-sm text-ink-3 sm:px-6">
					<Trans>{appName} is a working name for a product in development.</Trans>
				</p>
			</footer>
		</div>
	);
}
