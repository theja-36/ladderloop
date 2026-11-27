import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import z from "zod";
import { TeamsPage } from "@/features/teams/teams-page";
import { getPageTitle } from "@/libs/seo";

function Teams() {
	const { invite } = Route.useSearch();
	return <TeamsPage invite={invite} />;
}

export const Route = createFileRoute("/dashboard/career/teams/")({
	validateSearch: z.object({ invite: z.string().min(1).optional().catch(undefined) }),
	head: () => ({ meta: [{ title: getPageTitle(t`Teams`) }] }),
	component: Teams,
});
