import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { EvidencePage } from "@/features/workspace/evidence-page";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/career/evidence")({
	head: () => ({ meta: [{ title: getPageTitle(t`Project evidence`) }] }),
	component: EvidencePage,
});
