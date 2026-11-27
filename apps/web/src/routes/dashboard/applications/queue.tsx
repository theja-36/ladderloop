import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { ApplicationQueuePage } from "@/features/workspace/queue-page";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/applications/queue")({
	head: () => ({ meta: [{ title: getPageTitle(t`Application queue`) }] }),
	component: ApplicationQueuePage,
});
