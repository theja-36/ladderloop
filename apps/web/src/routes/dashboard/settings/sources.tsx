import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { SourcesSettings } from "@/features/settings/sources";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/settings/sources")({
	head: () => ({ meta: [{ title: getPageTitle(t`Job sources`) }] }),
	component: SourcesSettings,
});
