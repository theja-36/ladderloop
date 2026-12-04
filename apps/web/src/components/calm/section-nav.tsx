import { useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { m } from "motion/react";

type Section = "discover" | "applications" | "career";

const link =
	"relative isolate shrink-0 rounded-full px-3.5 py-1.5 text-[13.5px]/[20px] font-medium whitespace-nowrap text-ink-2 transition-colors duration-(--d1) hover:text-ink focus-visible:outline-2 focus-visible:outline-ink pointer-coarse:py-2.5";
const here = "font-semibold text-on-accent";

/** The pages that sit side by side under one navigation place. Scrolls sideways on a narrow phone, never wraps. */
export function SectionNav({ section }: { section: Section }) {
	const { t } = useLingui();
	const items = {
		discover: [
			{ to: "/dashboard/discover", label: t`Roles` },
			{ to: "/dashboard/discover/employers", label: t`Employers` },
		],
		applications: [
			{ to: "/dashboard/applications", label: t`Pipeline` },
			{ to: "/dashboard/applications/queue", label: t`Queue` },
			{ to: "/dashboard/autopilot", label: t`Autopilot` },
			{ to: "/dashboard/applications/readiness", label: t`Readiness` },
			{ to: "/dashboard/applications/updates", label: t`Email updates` },
		],
		career: [
			{ to: "/dashboard/career", label: t`Coach` },
			{ to: "/dashboard/career/portfolio", label: t`Portfolio` },
			{ to: "/dashboard/career/evidence", label: t`Project evidence` },
			{ to: "/dashboard/career/outreach", label: t`Contacts` },
			{ to: "/dashboard/career/offers", label: t`Offers` },
			{ to: "/dashboard/career/teams", label: t`Teams` },
		],
	} as const;
	const label = { discover: t`Discover pages`, applications: t`Application pages`, career: t`Career pages` }[section];
	return (
		<nav
			aria-label={label}
			className="-mx-1 mb-4 flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-full border-[1.5px] border-outline bg-sunken p-1"
		>
			{items[section].map((item) => (
				<Link
					key={item.to}
					to={item.to}
					className={link}
					activeOptions={{ exact: true, includeSearch: false }}
					activeProps={{ className: `${link} ${here}` }}
				>
					{({ isActive }) => (
						<>
							{isActive && (
								<m.span
									layoutId={`section-chip-${section}`}
									aria-hidden="true"
									className="absolute inset-0 -z-10 rounded-full border-[1.5px] border-outline bg-accent shadow-[2px_2px_0_var(--sticker)]"
									transition={{ type: "spring", bounce: 0.18, duration: 0.4 }}
								/>
							)}
							{item.label}
						</>
					)}
				</Link>
			))}
		</nav>
	);
}
