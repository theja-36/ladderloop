import { createFileRoute } from "@tanstack/react-router";
import { Homepage } from "@/features/homepage/page";
import { LolHome } from "@/features/ladderloop-home/page";
import { getHomepageMeta, getLolHomeMeta } from "@/libs/seo";

// An instance's root resume (`ROOT_RESUME_ID`) is served by the server as a web page; the app only shows the home.
// The inherited upstream homepage appears only when an operator turns the marketing pages on; by default `/` is lol's own.
export const Route = createFileRoute("/_home/")({
	component: HomeRoute,
	head: ({ match }) => {
		const { title, description } = match.context.flags.marketingPages ? getHomepageMeta() : getLolHomeMeta();
		return { meta: [{ title }, { name: "description", content: description }] };
	},
});

function HomeRoute() {
	const { flags } = Route.useRouteContext();
	return flags.marketingPages ? <Homepage /> : <LolHome canSignUp={!flags.disableSignups} />;
}
