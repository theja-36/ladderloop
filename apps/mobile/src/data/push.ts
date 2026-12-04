import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import Storage from "expo-sqlite/kv-store";
import { Platform } from "react-native";
import { client } from "@/api/client";

/**
 * Push from the server to this phone (new matches, applications ready, an employer's reply, a follow-up sent). It
 * goes through Expo's push service and needs the app's Expo project id (EXPO_PROJECT_ID at build time); without it the
 * app says push is not set up. The words on the lock screen are fixed per kind: no employer, job or name.
 */
const TOKEN_KEY = "push:expo-token";

export const pushProjectId = (): string | null => {
	const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
	return extra?.eas?.projectId ?? null;
};

export const pushAvailable = () => pushProjectId() !== null;

export const registeredToken = () => Storage.getItemSync(TOKEN_KEY);

/** Asks permission, gets this phone's Expo push token and registers it with the account. False when declined. */
export async function registerThisPhone(scope?: string): Promise<boolean> {
	const projectId = pushProjectId();
	if (!projectId) return false;
	const permission = await Notifications.getPermissionsAsync();
	const granted =
		permission.granted || (permission.canAskAgain && (await Notifications.requestPermissionsAsync()).granted);
	if (!granted) return false;
	const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
	await client.push.register(
		{ kind: "expo", token, label: Platform.OS === "ios" ? "iPhone" : "Android phone" },
		{ context: { scope } },
	);
	Storage.setItemSync(TOKEN_KEY, token);
	return true;
}

/** Stops push to this phone for the signed-in account. Used by the switch and before signing out. */
export async function forgetThisPhone(scope?: string): Promise<void> {
	const token = registeredToken();
	if (!token) return;
	try {
		await client.push.remove({ target: token }, { context: { scope } });
	} finally {
		Storage.removeItemSync(TOKEN_KEY);
	}
}
