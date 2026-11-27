import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { ReviewPage } from "@/features/teams/review-page";
import { getPageTitle } from "@/libs/seo";

function Review() {
	const { reviewId } = Route.useParams();
	return <ReviewPage key={reviewId} reviewId={reviewId} />;
}

export const Route = createFileRoute("/dashboard/career/teams/review/$reviewId")({
	head: () => ({ meta: [{ title: getPageTitle(t`Review`) }] }),
	component: Review,
});
