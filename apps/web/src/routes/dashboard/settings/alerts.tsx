import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { AlertsSettings } from "@/features/settings/alerts";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/settings/alerts")({
	head: () => ({ meta: [{ title: getPageTitle(t`Alerts`) }] }),
	component: AlertsSettings,
});
