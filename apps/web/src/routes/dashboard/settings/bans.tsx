import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { BansSettings } from "@/features/settings/bans";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/settings/bans")({
	head: () => ({ meta: [{ title: getPageTitle(t`Banned accounts`) }] }),
	component: BansSettings,
});
