import type { DoodleName } from "@/components/art/doodle";
import type { ComponentProps } from "react";
import { Trans } from "@lingui/react/macro";
import { buttonVariants } from "@reactive-resume/ui/components/button";
import { cn } from "@reactive-resume/utils/style";
import { Doodle } from "@/components/art/doodle";

type AuthTitleProps = ComponentProps<"h1"> & {
	/** The page's little comic sticker, set above the title. Each page of the family has its own object. */
	art?: DoodleName;
};

/**
 * The one title of a sign-in page: every page of the family uses the same size and position, in the display face. A
 * doodle lands above it, so the form side has its own moment on phones, where the painting is folded away.
 */
export function AuthTitle({ art, className, children, ...props }: AuthTitleProps) {
	return (
		<>
			{art && (
				<Doodle
					name={art}
					width={68}
					eager
					motion="land"
					className="-ms-1 mb-4 -rotate-6 max-sm:mb-3 max-sm:h-auto! max-sm:w-14! rtl:rotate-6"
				/>
			)}
			<h1
				className={cn("t-display text-balance outline-none max-sm:text-[38px] max-sm:leading-[44px]", className)}
				{...props}
			>
				{children}
			</h1>
		</>
	);
}

/** The sentence under the title. */
export function AuthLead({ className, ...props }: ComponentProps<"p">) {
	return <p className={cn("pt-2 t-body text-pretty wrap-anywhere text-ink-2", className)} {...props} />;
}

/** The quiet centred line under a form: a question and its link, or the way back. */
export function AuthFoot({ className, ...props }: ComponentProps<"p">) {
	return (
		<p
			className={cn(
				"mt-5 flex flex-wrap justify-center gap-x-1.5 t-small text-ink-3 [&_a]:font-medium [&_a]:text-accent-text [&_a]:underline-offset-4 [&_a]:hover:underline [&_button]:font-medium [&_button]:text-accent-text [&_button]:underline-offset-4 [&_button]:hover:underline",
				className,
			)}
			{...props}
		/>
	);
}

/** "or", between the form and the other ways to sign in. */
export function AuthOr() {
	return (
		<div className="my-6 flex items-center gap-3">
			<span className="h-0 flex-1 border-t border-dashed border-line-2" />
			<span className="rounded-full bg-sunken px-2.5 py-0.5 t-caption text-ink-3">
				<Trans context="Divider between the email form and other sign-in methods">or</Trans>
			</span>
			<span className="h-0 flex-1 border-t border-dashed border-line-2" />
		</div>
	);
}

type AuthActionVariant = "primary" | "secondary";

/** Classes of a full-width 44px action. Links that navigate stay links, so they take the look without the role. */
export const authAction = (variant: AuthActionVariant = "primary", className?: string) =>
	buttonVariants({ variant, size: "lg", className: cn("w-full", className) });
