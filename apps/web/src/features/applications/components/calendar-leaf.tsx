import { cn } from "@reactive-resume/utils/style";

type CalendarLeafProps = {
	/** Short month, already formatted for the person's locale and time zone ("Dec"). */
	month: string;
	/** Day of the month, already formatted ("4"). */
	day: string;
	className?: string;
};

/**
 * A row-sized tear-off calendar leaf (36 by 40): a coral band with the month over the day. The small sibling of
 * `CalendarPage`, for the start of an interview row. Decorative: the row's own text says the date in words.
 */
export function CalendarLeaf({ month, day, className }: CalendarLeafProps) {
	return (
		<span
			aria-hidden="true"
			data-slot="calendar-leaf"
			className={cn(
				"flex w-9 shrink-0 flex-col overflow-hidden rounded-[8px] bg-raised text-center shadow-[0_0_0_1.5px_var(--outline),2px_2px_0_var(--sticker)] select-none dark:bg-surface",
				className,
			)}
		>
			<span className="bg-accent py-px text-[9.5px]/[13px] font-semibold tracking-wide text-on-accent">{month}</span>
			<span className="font-display text-[16px]/[22px] font-bold tabular-nums">{day}</span>
		</span>
	);
}
