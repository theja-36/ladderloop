import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { OutreachPage } from "@/features/workspace/outreach-page";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/career/outreach")({
	head: () => ({ meta: [{ title: getPageTitle(t`Outreach`) }] }),
	component: OutreachPage,
});
