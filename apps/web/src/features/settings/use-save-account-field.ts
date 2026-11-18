import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { toast } from "@reactive-resume/ui/components/toast";
import { authClient } from "@/libs/auth/client";
import { getReadableErrorMessage } from "@/libs/error-message";
import { sessionQueryKey } from "@/libs/root-context";

type AccountFields = { residenceCountry?: string | null };

/** Saves account fields through Better Auth, then refreshes the session so every screen sees the new value. */
export function useSaveAccountField() {
	const router = useRouter();
	const queryClient = useQueryClient();
	return async (fields: AccountFields, failure: string) => {
		const { error } = await authClient.updateUser(fields);
		if (error) {
			toast.add({ type: "error", description: getReadableErrorMessage(error, failure) });
			return false;
		}
		await queryClient.invalidateQueries({ queryKey: sessionQueryKey });
		await router.invalidate();
		return true;
	};
}
