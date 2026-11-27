import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { ReadinessCentrePage } from "@/features/workspace/readiness-page";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/applications/readiness")({
	head: () => ({ meta: [{ title: getPageTitle(t`Readiness`) }] }),
	component: ReadinessCentrePage,
});
