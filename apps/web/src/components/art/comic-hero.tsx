import type { ReactNode } from "react";
import { cn } from "@reactive-resume/utils/style";
import { Doodle } from "./doodle";

type ComicHeroProps = {
	/** The page title and its one quiet line. */
	children: ReactNode;
	/** The coach's one line, set in a speech bubble under the title. */
	bubble?: ReactNode;
	/** Actions at the top end of the hero (the phone header's buttons). */
	actions?: ReactNode;
	className?: string;
};

/**
 * Today's hero: a big page title, one speech-bubble line from the coach and a ladder-loop and rocket drawn flat in
 * ink and yellow, on paper with a few halftone dots. The drawing and the dots are decorative and hidden from assistive
 * tech; the rocket settles after a few bobs and stays still.
 */
export function ComicHero({ children, bubble, actions, className }: ComicHeroProps) {
	return (
		<section data-slot="comic-hero" className={cn("relative isolate", className)}>
			<div className="flex items-start justify-between gap-4">
				<div className="flex min-w-0 flex-1 flex-col gap-1 pt-1">{children}</div>
				{actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
			</div>

			<div className="relative mt-5 flex items-end gap-4 pb-2 sm:mt-4">
				{bubble && (
					<p className="bubble relative z-10 max-w-[44ch] px-4 py-3 text-[15px]/6 font-medium text-ink shadow-[3px_3px_0_var(--sticker)]">
						{bubble}
					</p>
				)}
				<div
					aria-hidden="true"
					className="relative ms-auto h-[104px] w-[200px] shrink-0 max-sm:h-[84px] max-sm:w-[150px]"
				>
					<span className="absolute inset-y-0 -inset-e-4 w-44 halftone text-ink/25 max-sm:w-32" />
					<Doodle name="loop" width={112} className="absolute start-0 bottom-0 max-sm:h-[84px]! max-sm:w-[84px]!" />
					<Doodle
						name="rocket"
						width={92}
						eager
						motion="bob"
						className="absolute end-1 bottom-2 rotate-12 max-sm:h-[72px]! max-sm:w-[72px]!"
					/>
				</div>
			</div>
		</section>
	);
}
