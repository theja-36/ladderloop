import type { ComponentProps } from "react";
import { cn } from "@reactive-resume/utils/style";

type DocumentThumbProps = Omit<ComponentProps<"span">, "children"> & {
	kind?: "resume" | "letter";
};

/**
 * Calm document thumbnail, row size (`.dth`): a 32 by 44 sheet that stands for a resume or a cover letter at the
 * start of a list row. Paper is white in both themes and keeps square 2px corners, so its inks are fixed.
 */
export function DocumentThumb({ kind = "resume", className, ...props }: DocumentThumbProps) {
	const line = "block h-0.5 rounded-[1px] bg-[#d3cfc7]";

	return (
		<span
			aria-hidden="true"
			data-kind={kind}
			className={cn(
				"relative flex h-11 w-8 shrink-0 flex-col gap-[3px] rounded-[3px] bg-paper px-[5px] py-1.5 shadow-[0_0_0_1.5px_var(--outline),2px_2px_0_var(--sticker)]",
				className,
			)}
			{...props}
		>
			<span
				className={cn(
					"mb-0.5 block h-[3px] rounded-[1px]",
					kind === "letter" ? "w-[35%] bg-[#5b5b5b]" : "w-[55%] bg-[#e5483f]",
				)}
			/>
			<span className={line} />
			<span className={cn(line, "w-4/5")} />
			<span className={line} />
			<span className={cn(line, "w-[65%]")} />
			{/* A letter is sealed: a small wax seal at its foot, as on the envelopes on the desk. */}
			{kind === "letter" && (
				<span className="absolute -end-1 -bottom-1 size-2.5 rounded-full bg-[#ffcf3f] ring-1 ring-[#14110d]" />
			)}
		</span>
	);
}
