import type { ReactNode } from "react";
import { Icon } from "@reactive-resume/ui/components/icon";
import { cn } from "@reactive-resume/utils/style";

/** A plain statement of what a screen does not do. Part of the screen, not a pop-up. */
export function Boundary({ children, className }: { children: ReactNode; className?: string }) {
	return (
		<p
			role="note"
			className={cn(
				"flex items-start gap-2.5 rounded-xl border-[1.5px] border-outline bg-sunken px-3.5 py-3 text-[13px]/[19px] text-ink-2",
				className,
			)}
		>
			<Icon name="info" size={16} className="mt-px shrink-0 text-ink-3" />
			<span className="min-w-0">{children}</span>
		</p>
	);
}

/** A labelled field with an optional hint underneath. */
export function Field({
	id,
	label,
	hint,
	children,
}: {
	id: string;
	label: ReactNode;
	hint?: ReactNode;
	children: ReactNode;
}) {
	return (
		<div className="grid min-w-0 content-start gap-1.5">
			<label htmlFor={id} className="text-[13px]/[18px] font-medium text-ink-2">
				{label}
			</label>
			{children}
			{hint && (
				<p id={`${id}-hint`} className="text-[12px]/[16px] text-ink-3">
					{hint}
				</p>
			)}
		</div>
	);
}
