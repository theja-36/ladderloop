import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { LinkedInPage } from "@/features/linkedin/linkedin-page";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/career/linkedin")({
	head: () => ({ meta: [{ title: getPageTitle(t`LinkedIn`) }] }),
	component: LinkedInPage,
});
