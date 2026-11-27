import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { PlanSettings } from "@/features/settings/plan";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/settings/plan")({
	head: () => ({ meta: [{ title: getPageTitle(t`Plan`) }] }),
	component: PlanSettings,
});
