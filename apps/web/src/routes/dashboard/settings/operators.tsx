import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { OperatorsSettings } from "@/features/settings/operators";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/settings/operators")({
	head: () => ({ meta: [{ title: getPageTitle(t`Operators`) }] }),
	component: OperatorsSettings,
});
