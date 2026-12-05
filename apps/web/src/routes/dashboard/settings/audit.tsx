import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { AuditSettings } from "@/features/settings/audit";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/settings/audit")({
	head: () => ({ meta: [{ title: getPageTitle(t`Audit log`) }] }),
	component: AuditSettings,
});
