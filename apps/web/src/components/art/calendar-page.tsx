import { cn } from "@reactive-resume/utils/style";

type CalendarPageProps = {
	/** Short weekday, already formatted for the person's locale ("Fri"). */
	weekday: string;
	/** Day of the month, already formatted ("4"). */
	day: string;
	/** Short month, already formatted ("Dec"). */
	month: string;
	className?: string;
};

/**
 * A flat comic calendar sticker: a yellow month band, the day large on white, an ink outline and a hard offset shadow.
 * Used where a single date is the point of a card (the next interview, a deadline). Decorative: the card's own text
 * says the date in words.
 */
export function CalendarPage({ weekday, day, month, className }: CalendarPageProps) {
	return (
		<div
			aria-hidden="true"
			data-slot="calendar-page"
			className={cn(
				"art-land relative w-[72px] shrink-0 -rotate-2 overflow-hidden select-none",
				"rounded-[14px] border-[1.5px] border-outline bg-raised text-ink shadow-[3px_3px_0_var(--sticker)]",
				className,
			)}
		>
			<div className="flex h-6 items-center justify-center border-b-[1.5px] border-outline bg-accent text-[11px] leading-none font-bold tracking-wide text-on-accent">
				{month}
			</div>
			<div className="flex flex-col items-center pt-1 pb-2">
				<span className="font-display text-[30px] leading-8 font-bold tracking-[-0.03em] tabular-nums">{day}</span>
				<span className="text-[11px] leading-3 font-medium text-ink-2">{weekday}</span>
			</div>
		</div>
	);
}
