import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Link, Outlet } from "@tanstack/react-router";
import { BrandIcon } from "@reactive-resume/ui/components/brand-icon";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { Doodle } from "@/components/art/doodle";

const paper =
	"absolute h-[89.8%] w-[74.3%] overflow-hidden rounded-paper border-[1.5px] border-outline bg-paper shadow-[4px_4px_0_var(--sticker)]";

/**
 * Every sign-in page shares one frame: the brand at the top, one 412px column for the form, one title size. From 1024
 * the other half is a comic panel: a speech-bubble headline, two resumes stuck on the page with an offset shadow, and a
 * ladder-loop with a rocket, over a few halftone dots. On phones the panel folds away and a small rocket stays by the
 * brand, so the form keeps the whole screen.
 */
export function AuthLayout() {
	return (
		<div className="flex min-h-svh bg-bg">
			<div className="relative flex min-w-0 flex-1 flex-col">
				<div className="flex h-16 shrink-0 items-center justify-between px-3 sm:px-5">
					<Link
						to="/"
						className="flex h-10 items-center gap-2.5 rounded-lg px-2 font-display text-[19px] leading-6 font-bold tracking-[-0.02em] [view-transition-name:auth-brand] hover:bg-hover"
					>
						<BrandIcon variant="icon" alt="" className="size-8 shrink-0 -rotate-6 rtl:rotate-6" />
						{appName}
					</Link>
					<Doodle name="rocket" width={48} eager motion="bob" className="me-2 lg:hidden rtl:-scale-x-100" />
				</div>

				<div className="flex flex-1 flex-col items-center justify-center pt-4 pb-14 sm:pt-6 sm:pb-20">
					<div className="flex w-full max-w-[412px] flex-col px-4">
						<Outlet />
					</div>
				</div>
			</div>

			<aside className="hidden p-3 ps-0 lg:sticky lg:top-0 lg:flex lg:h-svh lg:w-[48%] lg:shrink-0 xl:w-auto xl:flex-1">
				<div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[28px] border-[1.5px] border-outline bg-sunken">
					<span aria-hidden="true" className="absolute -inset-e-4 -top-4 h-72 w-72 halftone text-ink/25" />
					<span
						aria-hidden="true"
						className="absolute -inset-s-6 -bottom-6 h-56 w-56 rotate-180 halftone text-ink/20"
					/>
					<div className="relative z-10 flex items-start justify-between gap-6 px-10 pt-10 xl:px-14 xl:pt-12">
						<div className="max-w-[26ch]">
							<p className="t-root-title text-balance">
								<Trans>Your resume and your job search, in one place.</Trans>
							</p>
							<p className="pt-2 t-ui text-ink-2">
								<Trans>Nothing is sent without your say. Export or delete your data any time.</Trans>
							</p>
						</div>
						<Doodle name="rocket" width={84} motion="bob" className="mt-1 rotate-12 max-xl:hidden" />
					</div>

					{/* Two resumes stuck on the page, a little crooked. */}
					<div className="relative flex min-h-0 flex-1 items-center justify-center px-10 py-6">
						<div
							role="img"
							aria-label={t`Two resumes made with ${appName}`}
							data-stagger
							className="relative aspect-[584/684] h-full max-h-[500px]"
						>
							<div data-design="paper" className={`${paper} start-0 top-0 -rotate-3 rtl:rotate-3`}>
								<img src="/templates/thumb/ditto.webp" alt="" className="size-full object-cover" />
							</div>
							<div data-design="paper" className={`${paper} end-0 bottom-0 rotate-1 rtl:-rotate-1`}>
								<img src="/templates/thumb/onyx.webp" alt="" className="size-full object-cover" />
							</div>
							<Doodle name="burst" width={72} className="absolute end-[2%] bottom-[58%] rotate-6" />
						</div>
						<Doodle name="ladder" width={92} className="absolute start-[4%] bottom-[6%] -rotate-12" />
					</div>
				</div>
			</aside>
		</div>
	);
}
