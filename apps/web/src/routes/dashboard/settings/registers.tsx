import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { RegistersSettings } from "@/features/settings/registers";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/settings/registers")({
	head: () => ({ meta: [{ title: getPageTitle(t`Sponsor registers`) }] }),
	component: RegistersSettings,
});
