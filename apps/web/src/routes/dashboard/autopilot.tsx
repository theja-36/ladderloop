import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { AutopilotPage } from "@/features/autopilot/inbox-page";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/autopilot")({
	head: () => ({ meta: [{ title: getPageTitle(t`Autopilot`) }] }),
	component: AutopilotPage,
});
