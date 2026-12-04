import type * as React from "react";
import { Input as InputPrimitive } from "@base-ui/react/input";
import { cn } from "@reactive-resume/utils/style";

/**
 * Shared by text inputs and textareas: a 1.5px ink edge on `raised`. Focus is a flat 3px yellow ring (no blur) plus a
 * 2px ink outline, because the yellow alone is too faint on paper (about 1.4:1); an
 * invalid field shows the same in danger. Inline padding is 12px from the outer edge (11 + the 1px border).
 */
const inputBaseClassName =
	"w-full min-w-0 rounded-md border-[1.5px] border-control-border bg-raised text-ink text-sm leading-5 outline-none transition-[border-color,box-shadow] duration-quick placeholder:text-ink-3 focus:shadow-[0_0_0_3px_var(--accent)] focus-visible:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-ink disabled:cursor-not-allowed disabled:bg-sunken disabled:text-ink-3 aria-invalid:border-danger aria-invalid:shadow-[0_0_0_3px_var(--danger-soft)]";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
	return (
		<InputPrimitive
			type={type}
			data-slot="input"
			className={cn(
				inputBaseClassName,
				"h-10 px-[10.5px] file:inline-flex file:h-6 file:border-0 file:bg-transparent file:font-medium file:text-ink pointer-coarse:h-11",
				className,
			)}
			{...props}
		/>
	);
}

export { Input, inputBaseClassName };
