import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { DiscoverPage } from "@/features/discover/discover-page";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/discover")({
	head: () => ({ meta: [{ title: getPageTitle(t`Discover`) }] }),
	component: DiscoverPage,
});
