import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useDeferredValue, useState } from "react";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Checkbox } from "@reactive-resume/ui/components/checkbox";
import { EmptyState } from "@reactive-resume/ui/components/empty-state";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Input } from "@reactive-resume/ui/components/input";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { countryName } from "@reactive-resume/utils/region";
import { instantDate } from "./format";
import { Boundary } from "./parts";
import { Doodle } from "@/components/art/doodle";
import { Stamp } from "@/components/art/stamp";
import { Page, PageBody, RootHeader } from "@/components/calm/page";
import { SectionNav } from "@/components/calm/section-nav";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { monogram } from "@/features/discover/format";
import { orpc } from "@/libs/orpc/client";

export function EmployersPage() {
	const { t, i18n } = useLingui();
	const [query, setQuery] = useState("");
	const [followingOnly, setFollowingOnly] = useState(false);
	const [earlyCareerOnly, setEarlyCareerOnly] = useState(false);
	const [startupOnly, setStartupOnly] = useState(false);
	const search = useDeferredValue(query.trim());
	const list = useQuery({
		...orpc.employers.list.queryOptions({
			input: { query: search, followingOnly, earlyCareerOnly, startupOnly },
		}),
		placeholderData: (previous) => previous,
	});
	const filtered = Boolean(search) || followingOnly || earlyCareerOnly || startupOnly;
	const toggles = [
		{ id: "following", label: t`Following`, value: followingOnly, set: setFollowingOnly },
		{ id: "early", label: t`Has early-career roles`, value: earlyCareerOnly, set: setEarlyCareerOnly },
		{ id: "startup", label: t`Tagged startup by you`, value: startupOnly, set: setStartupOnly },
	];

	return (
		<Page>
			<PageBody>
				<SectionNav section="discover" />
				<RootHeader
					art={<Doodle name="magnifier" width={64} />}
					title={<Trans>Employers</Trans>}
					subtitle={<Trans>Built from the listings this server has read. Follow one, or keep a private note.</Trans>}
				/>
				<Boundary className="mt-4">
					<Trans>
						A count here is the listings {appName} holds, not every job an employer has. No source says how big or old a
						company is, so "startup" is your own tag.
					</Trans>
				</Boundary>

				<div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
					<div className="relative w-full sm:w-72">
						<Icon name="magnifying-glass" size={16} className="absolute start-3 top-1/2 -translate-y-1/2 text-ink-3" />
						<Input
							type="search"
							value={query}
							onChange={(event) => setQuery(event.target.value)}
							aria-label={t`Search employers by name`}
							placeholder={t`Search by name`}
							className="ps-9"
						/>
					</div>
					{toggles.map((toggle) => (
						<label key={toggle.id} className="flex min-h-9 items-center gap-2 text-[13px]/[18px] text-ink-2">
							<Checkbox checked={toggle.value} onCheckedChange={(checked) => toggle.set(checked === true)} />
							{toggle.label}
						</label>
					))}
				</div>

				<div className="mt-5">
					{list.isPending ? (
						<CareerLoading />
					) : list.isError ? (
						<CareerLoadError onRetry={() => void list.refetch()} />
					) : list.data.employers.length === 0 ? (
						<EmptyState
							art={<Doodle name="globe" width={104} />}
							title={filtered ? <Trans>No employer matches these filters</Trans> : <Trans>No employers yet</Trans>}
							description={
								filtered ? (
									<Trans>Remove a filter to see more.</Trans>
								) : (
									<Trans>
										No job source has been read on this server, so there is no employer to show. That is a coverage gap,
										not a sign that nobody is hiring.
									</Trans>
								)
							}
						/>
					) : (
						<ul data-stagger aria-label={t`Employers`} className="grid gap-3 md:grid-cols-2">
							{list.data.employers.map((employer) => (
								<li key={employer.key} className="min-w-0">
									<Link
										to="/dashboard/discover/employers/$employerKey"
										params={{ employerKey: employer.key }}
										className="flex h-full min-w-0 card-link items-start gap-3 card p-4"
									>
										<Stamp seed={employer.name} size={44} tilt>
											{monogram(employer.name)}
										</Stamp>
										<span className="grid min-w-0 flex-1 gap-1">
											<span className="t-heading [overflow-wrap:anywhere] text-ink">{employer.name}</span>
											<span className="text-[13px]/[18px] text-ink-3">
												<Plural value={employer.openRoles} one="# listing held" other="# listings held" />
												{employer.countries.length > 0 &&
													` · ${employer.countries.map((code) => countryName(code, i18n.locale)).join(", ")}`}
											</span>
											{employer.lastCheckedAt && (
												<span className="text-[12px]/[16px] text-ink-3">
													{t`${employer.sources.join(", ")}, checked ${instantDate(employer.lastCheckedAt, i18n.locale)}`}
												</span>
											)}
											<span className="flex flex-wrap gap-1.5 pt-1 empty:hidden">
												{employer.isSample && <Badge className="bg-sample-soft text-sample-text">{t`Sample`}</Badge>}
												{employer.following && <Badge variant="accent">{t`Following`}</Badge>}
												{employer.earlyCareerRoles > 0 && (
													<Badge variant="info">
														<Plural value={employer.earlyCareerRoles} one="# early-career" other="# early-career" />
													</Badge>
												)}
												{employer.isStartup && <Badge variant="outline">{t`Startup (your tag)`}</Badge>}
												{employer.hasNote && <Badge variant="outline">{t`Your note`}</Badge>}
											</span>
										</span>
									</Link>
								</li>
							))}
						</ul>
					)}
				</div>
			</PageBody>
		</Page>
	);
}
