import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { EmployersPage } from "@/features/workspace/employers-page";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/discover_/employers/")({
	head: () => ({ meta: [{ title: getPageTitle(t`Employers`) }] }),
	component: EmployersPage,
});
