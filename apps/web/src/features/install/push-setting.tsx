import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { currentSubscription, deviceLabel, pushSupported, subscribe, unsubscribe } from "./push";
import { List } from "@/components/calm/list-row";
import { SettingsRow, SettingsSection, TextAction } from "@/features/settings/section";
import { toastError } from "@/libs/error-message";
import { client, orpc } from "@/libs/orpc/client";

/**
 * Notifications on this device: new matches, applications ready for review, an employer's reply, a follow-up sent.
 * They say only what happened; no employer, job or name reaches the device.
 */
export function PushSetting() {
	const queryClient = useQueryClient();
	const config = useQuery(orpc.push.config.queryOptions({ input: {} }));
	const subscribed = useQuery({
		queryKey: ["push", "this-browser"],
		queryFn: async () => Boolean(await currentSubscription()),
		enabled: pushSupported(),
	});
	const refresh = () => queryClient.invalidateQueries({ queryKey: ["push", "this-browser"] });
	const turnOn = useMutation({
		mutationFn: async () => {
			const key = config.data?.webPublicKey;
			if (!key) throw new Error("not configured");
			const subscription = await subscribe(key);
			if (!subscription) return false;
			await client.push.register({ kind: "web", ...subscription, label: deviceLabel() });
			return true;
		},
		onSuccess: (on) => {
			if (!on) toastError(new Error("denied"), t`Notifications are blocked for this site in your browser settings.`);
			return refresh();
		},
		onError: (error) => toastError(error, t`Couldn't turn notifications on. Try again.`),
	});
	const turnOff = useMutation({
		mutationFn: async () => {
			const endpoint = await unsubscribe();
			if (endpoint) await client.push.remove({ target: endpoint });
		},
		onSuccess: refresh,
		onError: (error) => toastError(error, t`Couldn't turn notifications off. Try again.`),
	});

	const description = !pushSupported() ? (
		<Trans>This browser can't show notifications from websites.</Trans>
	) : config.data && !config.data.webPublicKey ? (
		<Trans>Notifications aren't set up on this server yet.</Trans>
	) : subscribed.data ? (
		<Trans>
			On for this browser: new matches, applications ready for you, employer replies. No job or employer names.
		</Trans>
	) : (
		<Trans>New matches, applications ready for you and employer replies, without job or employer names.</Trans>
	);
	const canChange = pushSupported() && Boolean(config.data?.webPublicKey);

	return (
		<SettingsSection title={<Trans>Notifications</Trans>} id="notifications">
			<List>
				<SettingsRow title={<Trans>Notifications on this device</Trans>} description={description}>
					{canChange &&
						(subscribed.data ? (
							<TextAction onClick={() => turnOff.mutate()}>
								<Trans>Turn off</Trans>
							</TextAction>
						) : (
							<TextAction onClick={() => turnOn.mutate()}>
								<Trans>Turn on</Trans>
							</TextAction>
						))}
				</SettingsRow>
			</List>
		</SettingsSection>
	);
}
