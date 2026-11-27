import { useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";

type Section = "discover" | "applications" | "career";

const link =
	"shrink-0 rounded-full px-3 py-1.5 text-[13px]/[18px] font-medium whitespace-nowrap text-ink-3 transition-colors duration-(--d1) hover:text-ink focus-visible:outline-2 focus-visible:outline-accent pointer-coarse:py-2.5";
const here = "bg-surface text-ink shadow-card ring-1 ring-line";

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
		<nav aria-label={label} className="-mx-1 mb-3 flex gap-1 overflow-x-auto px-1 py-1">
			{items[section].map((item) => (
				<Link
					key={item.to}
					to={item.to}
					className={link}
					activeOptions={{ exact: true, includeSearch: false }}
					activeProps={{ className: `${link} ${here}` }}
				>
					{item.label}
				</Link>
			))}
		</nav>
	);
}
