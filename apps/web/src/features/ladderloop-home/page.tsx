import type { DoodleName } from "@/components/art/doodle";
import type { ReactNode } from "react";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { BrandIcon } from "@reactive-resume/ui/components/brand-icon";
import { buttonVariants } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { cn } from "@reactive-resume/utils/style";
import { Doodle } from "@/components/art/doodle";
import { Stamp } from "@/components/art/stamp";

/**
 * lol's own public page (D-018, D-025). It says only what the product does today: nothing about pricing, nothing that
 * promises a job, an interview or an application-tracking-system result, and no job feed it doesn't have. Plain
 * server-independent markup, so it works without scripts and reads in any theme.
 *
 * The LadderLoop look: the headline on paper with a rocket and a ladder drawn flat in ink and yellow, then a small
 * example of the applications board stuck on the page. Comic spot illustrations mark each thing it does.
 */
export function LolHome({ canSignUp = true }: { canSignUp?: boolean }) {
	return (
		<div className="min-h-dvh overflow-x-clip bg-bg font-ui text-ink">
			<a
				href="#main"
				className="fixed start-4 top-2.5 z-50 -translate-y-[160%] rounded-md bg-ink px-3.5 py-2.5 text-sm font-semibold text-bg transition-transform focus:translate-y-0"
			>
				<Trans>Skip to content</Trans>
			</a>
			<header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
				<Link
					to="/"
					className="flex items-center gap-2.5 rounded-lg font-display text-xl font-bold tracking-[-0.02em]"
					aria-label={appName}
				>
					<BrandIcon variant="icon" alt="" className="size-9 -rotate-6 rtl:rotate-6" />
					{appName}
				</Link>
				<nav aria-label={t`Account`} className="flex items-center gap-2">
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

			<main id="main" className="grid gap-24 pb-24 max-sm:gap-16">
				<section aria-labelledby="home-hero">
					<div className="relative mx-auto flex max-w-6xl flex-col items-center px-4 pt-10 text-center sm:px-6 sm:pt-16">
						<span
							aria-hidden="true"
							className="absolute -inset-s-2 -top-2 h-56 w-72 halftone text-ink/20 max-lg:hidden"
						/>
						<span
							aria-hidden="true"
							className="absolute -inset-e-2 top-24 h-56 w-72 halftone text-ink/20 max-lg:hidden"
						/>
						<Doodle
							name="ladder"
							width={104}
							eager
							motion="land"
							className="absolute start-[5%] top-[16%] -rotate-12 max-lg:hidden"
						/>
						<Doodle
							name="rocket"
							width={104}
							eager
							motion="bob"
							className="absolute end-[5%] top-[10%] rotate-12 max-lg:hidden"
						/>

						<p className="inline-flex -rotate-1 items-center gap-2 rounded-full border-[1.5px] border-outline bg-accent py-1 ps-1.5 pe-3.5 t-small font-medium text-on-accent shadow-[2px_2px_0_var(--sticker)]">
							<Stamp seed="lol" size={22}>
								<Icon name="paper-plane-tilt" size={10} />
							</Stamp>
							<Trans>For students and early-career job seekers</Trans>
						</p>
						<h1
							id="home-hero"
							className="mt-5 max-w-3xl t-display text-balance max-sm:text-[38px] max-sm:leading-[44px] sm:text-[60px] sm:leading-[64px]"
						>
							<Trans>Your job search, in one place you control</Trans>
						</h1>
						<p className="mt-5 max-w-2xl text-lg/7 text-pretty text-ink-2">
							<Trans>
								Keep one profile, write resumes and cover letters you can stand behind, save the jobs and internships
								you find, and follow each application from saved to outcome.
							</Trans>
						</p>
						<div className="mt-8 flex flex-wrap justify-center gap-3">
							{canSignUp ? (
								<Link to="/auth/register" className={cn(buttonVariants({ variant: "primary", size: "lg" }))}>
									<Trans>Get started</Trans>
									<Icon name="arrow-right" size={16} />
								</Link>
							) : null}
							<Link to="/auth/login" className={cn(buttonVariants({ variant: "secondary", size: "lg" }))}>
								<Trans>Sign in</Trans>
							</Link>
						</div>
					</div>

					<BoardPreview />
				</section>

				<section className="mx-auto grid w-full max-w-6xl gap-8 px-4 sm:px-6" aria-labelledby="home-does">
					<h2 id="home-does" className="t-root-title max-sm:text-[30px] max-sm:leading-9">
						<Trans>What you can do today</Trans>
					</h2>
					<ul data-stagger className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
						{(
							[
								{
									art: "pencil",
									title: <Trans>Write and keep resumes</Trans>,
									body: (
										<Trans>
											Edit beside a live page, keep versions, and export to PDF or Word. What you sent with an
											application stays exactly as it was.
										</Trans>
									),
								},
								{
									art: "magnifier",
									title: <Trans>Save jobs and internships</Trans>,
									body: (
										<Trans>
											Paste a posting or type the details. Anything the posting doesn't say stays "not stated", and a
											link you save is only a reference.
										</Trans>
									),
								},
								{
									art: "paperclip",
									title: <Trans>Track every application</Trans>,
									body: (
										<Trans>
											Stages, deadlines, follow-ups and notes in one record, with the resume and letter you sent.
										</Trans>
									),
								},
								{
									art: "jar",
									title: <Trans>Prepare and compare</Trans>,
									body: (
										<Trans>
											Prepare for interviews, and keep offers with their own currency and pay period, never converted
											behind your back.
										</Trans>
									),
								},
							] satisfies { art: DoodleName; title: ReactNode; body: ReactNode }[]
						).map((item, index) => (
							<li key={index} className="flex flex-col card p-6 pt-5">
								<Doodle name={item.art} width={64} className="-ms-1 mb-4" />
								<h3 className="t-heading">{item.title}</h3>
								<p className="mt-2 text-sm/6 text-ink-2">{item.body}</p>
							</li>
						))}
					</ul>
				</section>

				<section
					className="mx-auto grid w-full max-w-6xl gap-8 px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-16"
					aria-labelledby="home-rules"
				>
					<div className="flex flex-col gap-3">
						<h2 id="home-rules" className="t-root-title max-sm:text-[30px] max-sm:leading-9">
							<Trans>How it behaves</Trans>
						</h2>
						<Doodle name="note" width={112} className="-ms-2 mt-2 -rotate-3 max-lg:hidden" />
					</div>
					<ul className="grid gap-3 text-ink-2">
						{[
							<Trans key="proposals">
								<strong className="text-ink">Suggestions are proposals.</strong> If you connect an AI provider, its
								edits show before and after, and nothing changes until you accept it. {appName} does not invent
								experience, dates or qualifications for you.
							</Trans>,
							<Trans key="apply">
								<strong className="text-ink">You apply, not {appName}.</strong> It never sends an application for you;
								you apply on the employer's site and record it here.
							</Trans>,
							<Trans key="countries">
								<strong className="text-ink">Your countries stay separate.</strong> Where you live, where you want to
								work, your language and your time zone are different settings.
							</Trans>,
						].map((rule, index) => (
							<li
								key={index}
								className="flex items-start gap-4 rounded-xl border-[1.5px] border-outline bg-surface p-5 t-body"
							>
								<span
									aria-hidden="true"
									className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full border-[1.5px] border-outline bg-accent text-on-accent"
								>
									<Icon name="seal-check" size={18} />
								</span>
								<span>{rule}</span>
							</li>
						))}
					</ul>
				</section>

				<section className="mx-auto w-full max-w-6xl px-4 sm:px-6" aria-labelledby="home-limits">
					<div className="flex flex-col gap-5 rounded-2xl border-[1.5px] border-outline bg-sunken p-6 sm:flex-row sm:items-center sm:gap-8 sm:p-8">
						<Doodle name="eraser" width={80} className="shrink-0 -rotate-6" />
						<div className="grid gap-2">
							<h2 id="home-limits" className="t-heading">
								<Trans>What {appName} doesn't do</Trans>
							</h2>
							<p className="max-w-[72ch] text-sm/6 text-ink-2">
								<Trans>
									It cannot promise a job, an interview or that any applicant tracking system will accept a resume. It
									does not have automatic job feeds yet, so no country is listed as covered: you add the jobs you find.
									Check each employer's own application page before you apply.
								</Trans>
							</p>
						</div>
					</div>
				</section>
			</main>

			<footer className="border-t-[1.5px] border-outline">
				<div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-6 sm:px-6">
					<BrandIcon variant="icon" alt="" className="size-6 -rotate-6 rtl:rotate-6" />
					<p className="text-sm text-ink-3">
						<Trans>{appName} is a working name for a product in development.</Trans>
					</p>
				</div>
			</footer>
		</div>
	);
}

type PreviewStage = "saved" | "applied" | "interview";

/**
 * A small, plainly labelled example of the applications board, resting on the desk's front edge: what the product
 * looks like, with made-up employers. It shows tracking only; nothing in it is a result lol promises.
 */
function BoardPreview() {
	const columns: { stage: PreviewStage; label: string; role: string; employer: string; note: string }[] = [
		{
			stage: "saved",
			label: t`Saved`,
			role: t`Data analyst intern`,
			employer: "Juniper Labs",
			note: t`Deadline in 9 days`,
		},
		{
			stage: "applied",
			label: t`Applied`,
			role: t`Junior UX researcher`,
			employer: "Harbor & Co.",
			note: t`Follow up next week`,
		},
		{
			stage: "interview",
			label: t`Interview`,
			role: t`Marketing assistant`,
			employer: "Northwind Studio",
			note: t`Prepare questions`,
		},
	];
	return (
		<figure className="relative z-10 mx-auto mt-12 max-w-4xl px-4 sm:px-6">
			<div className="rounded-2xl border-[1.5px] border-outline bg-surface p-3 shadow-[4px_4px_0_var(--sticker)] sm:p-4">
				<div aria-hidden="true" className="flex items-center gap-2 px-1 pb-3">
					<span className="size-2.5 rounded-full border border-outline bg-c-coral" />
					<span className="size-2.5 rounded-full border border-outline bg-c-yellow" />
					<span className="size-2.5 rounded-full border border-outline bg-c-blue" />
					<span className="ms-2 t-small font-medium text-ink-2">
						<Trans>Applications</Trans>
					</span>
				</div>
				<ul data-stagger className="grid gap-3 sm:grid-cols-3">
					{columns.map((column) => (
						<li
							key={column.stage}
							className="flex flex-col gap-2.5 rounded-xl p-2.5"
							style={{ background: `color-mix(in oklab, var(--stage-${column.stage}) 9%, var(--sunken))` }}
						>
							<span className="flex items-center gap-2 px-1 t-caption text-ink-2">
								<span
									aria-hidden="true"
									className="size-2 rounded-full"
									style={{ background: `var(--stage-${column.stage})` }}
								/>
								{column.label}
							</span>
							<span className="flex items-start gap-3 rounded-[14px] border-[1.5px] border-outline bg-raised p-3">
								<Stamp seed={column.employer} size={36} tilt>
									{column.employer.charAt(0)}
								</Stamp>
								<span className="flex min-w-0 flex-col">
									<span className="t-row-title text-[14px] leading-5">{column.role}</span>
									<span className="t-small text-ink-3">{column.employer}</span>
									<span className="mt-1.5 t-caption text-ink-2">{column.note}</span>
								</span>
							</span>
						</li>
					))}
				</ul>
			</div>
			<figcaption className="pt-3 text-center t-small text-ink-3">
				<Trans>An example of the applications board, with made-up employers.</Trans>
			</figcaption>
		</figure>
	);
}
