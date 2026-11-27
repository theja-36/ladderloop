import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { ConsistencyPage } from "@/features/linkedin/consistency-page";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/career/linkedin-check")({
	head: () => ({ meta: [{ title: getPageTitle(t`Check your resume against LinkedIn`) }] }),
	component: ConsistencyPage,
});
