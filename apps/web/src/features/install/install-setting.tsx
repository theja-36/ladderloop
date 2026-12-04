import { Trans } from "@lingui/react/macro";
import { useSyncExternalStore } from "react";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { installOffer, isAppleTouch, isInstalled } from "./install";
import { List } from "@/components/calm/list-row";
import { SettingsRow, SettingsSection, TextAction } from "@/features/settings/section";

export function InstallSetting() {
	const available = useSyncExternalStore(installOffer.subscribe, installOffer.available, () => false);
	const installed = isInstalled();
	return (
		<SettingsSection title={<Trans>This device</Trans>} id="install">
			<List>
				<SettingsRow
					title={<Trans>Install {appName}</Trans>}
					description={
						<>
							{installed ? (
								<Trans>{appName} is open as an installed app.</Trans>
							) : available ? (
								<Trans>Adds {appName} to your home screen or apps.</Trans>
							) : isAppleTouch() ? (
								<Trans>In Safari, choose Share, then Add to Home Screen.</Trans>
							) : (
								<Trans>If your browser can install web apps, use its menu: Install or Add to Home Screen.</Trans>
							)}{" "}
							<Trans>It still needs a connection, and it isn't an app store app.</Trans>
						</>
					}
				>
					{!installed && available && (
						<TextAction onClick={() => void installOffer.accept()}>
							<Trans>Install</Trans>
						</TextAction>
					)}
				</SettingsRow>
			</List>
		</SettingsSection>
	);
}
