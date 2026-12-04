import { m } from "motion/react";
import { TAB_SPRING } from "@/libs/motion";

/**
 * The phone tab bar's marker: a short accent bar on the active tab's top edge. Render it inside the active tab
 * (which must be `relative`); when another tab becomes active it springs across to it. Reduced motion moves it at
 * once through the root MotionConfig.
 */
export function MobileTabIndicator() {
	return (
		<m.span
			aria-hidden="true"
			layoutId="mobile-tab-indicator"
			transition={TAB_SPRING}
			className="absolute inset-x-0 -top-px mx-auto h-[3px] w-8 rounded-sm bg-ink"
		/>
	);
}

/**
 * The main phone navigation's marker: a soft pill behind the active tab's icon that springs to the next tab. Render it
 * inside the icon holder (which must be `relative`). Reduced motion moves it at once through the root MotionConfig.
 */
export function MobileTabPill() {
	return (
		<m.span
			aria-hidden="true"
			layoutId="mobile-tab-pill"
			transition={TAB_SPRING}
			className="absolute inset-0 rounded-full border-[1.5px] border-outline bg-accent"
		/>
	);
}
