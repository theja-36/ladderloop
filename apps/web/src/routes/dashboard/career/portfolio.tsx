import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { PortfolioPage } from "@/features/workspace/portfolio-page";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/career/portfolio")({
	head: () => ({ meta: [{ title: getPageTitle(t`Portfolio`) }] }),
	component: PortfolioPage,
});
