import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { TeamPage } from "@/features/teams/team-page";
import { getPageTitle } from "@/libs/seo";

function Team() {
	const { teamId } = Route.useParams();
	return <TeamPage key={teamId} teamId={teamId} />;
}

export const Route = createFileRoute("/dashboard/career/teams/$teamId")({
	head: () => ({ meta: [{ title: getPageTitle(t`Team`) }] }),
	component: Team,
});
