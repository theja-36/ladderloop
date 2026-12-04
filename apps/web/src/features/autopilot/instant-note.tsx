import { Trans } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { emailState } from "./logic";
import { orpc } from "@/libs/orpc/client";

/** One honest line under the notify choice: instant always writes an in-app notice; email only when delivery works. */
export function InstantAlertNote() {
	const preference = useQuery(orpc.discover.emailPreference.get.queryOptions({ input: {} }));
	const state = preference.data ? emailState(preference.data) : null;
	return (
		<p className="text-[13px]/[18px] text-ink-3">
			<Trans>
				Instant alerts look at new matches after each source read and show a notice in the app. They never cover
				listings with strong scam signs, closed listings or samples.
			</Trans>{" "}
			{state === "on" ? (
				<Trans>You also get at most one email per run, with a link that turns it off.</Trans>
			) : state === "opted-out" ? (
				<Trans>Email is off for you. Switch it on under Email to get one message per run.</Trans>
			) : state === "no-address" ? (
				<Trans>Email needs a verified address first, so for now they stay in the app.</Trans>
			) : state === "off-here" ? (
				<Trans>Email delivery isn't set up in this environment, so they stay in the app.</Trans>
			) : state === "review-mode" ? (
				<Trans>Email is in review mode here: messages are saved to a folder and not sent to anyone.</Trans>
			) : (
				<Trans>Email works only once delivery is set up and you have turned it on.</Trans>
			)}
		</p>
	);
}
