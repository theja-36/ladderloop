import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { ApplicationUpdatesPage } from "@/features/workspace/updates-page";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/applications/updates")({
	head: () => ({ meta: [{ title: getPageTitle(t`Email updates`) }] }),
	component: ApplicationUpdatesPage,
});
