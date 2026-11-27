import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { OnboardingPage } from "@/features/onboarding/onboarding-page";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/welcome")({
	head: () => ({ meta: [{ title: getPageTitle(t`Set up your search`) }] }),
	component: OnboardingPage,
});
