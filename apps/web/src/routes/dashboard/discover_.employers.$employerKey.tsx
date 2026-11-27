import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { EmployerPage } from "@/features/workspace/employer-page";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/discover_/employers/$employerKey")({
	head: () => ({ meta: [{ title: getPageTitle(t`Employer`) }] }),
	component: RouteComponent,
});

function RouteComponent() {
	const { employerKey } = Route.useParams();
	return <EmployerPage key={employerKey} employerKey={employerKey} />;
}
