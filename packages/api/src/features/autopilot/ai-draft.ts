import { ORPCError } from "@orpc/client";
import { aiProvidersService } from "../ai-providers/service";
import { reviewApplicationResume } from "../applications/resume-review";
import { applicationService } from "../applications/service";
import { draftLetterBody } from "../cover-letters/draft";
import { resumeService } from "../resume/service";

/**
 * Optional model drafting for autopilot, built on the existing letter and tailoring code, so every request is counted
 * against the person's AI allowance, monthly credits and spending cap there (features/ai/usage.ts). Autopilot adds no
 * path around them: when one refuses, the local drafts stay and the item says so.
 *
 * - The letter is a draft the person accepts or rejects; nothing is written to a letter document before that.
 * - Resume tailoring makes a copy for this application with every edit pending; the original resume is never changed.
 */
export type AiDraftResult = {
	letter: { text: string; aiOperationIds: string[] } | null;
	tailoring: { resumeId: string; threadId: string | null } | null;
	/** True when a request was refused for the allowance, credits or spending cap. */
	limitReached: boolean;
	failed: boolean;
};

export type AiDrafter = {
	/** Whether this person has a tested, enabled provider. False means local drafting, and says why. */
	available(userId: string): Promise<boolean>;
	draft(input: {
		userId: string;
		applicationId: string;
		resumeId: string;
		signal: AbortSignal;
	}): Promise<AiDraftResult>;
};

const isLimit = (error: unknown) => error instanceof ORPCError && error.code === "TOO_MANY_REQUESTS";

export const modelDrafter: AiDrafter = {
	async available(userId) {
		try {
			return Boolean(await aiProvidersService.getDefaultRunnable({ userId }));
		} catch {
			return false;
		}
	},
	async draft({ userId, applicationId, resumeId, signal }) {
		const result: AiDraftResult = { letter: null, tailoring: null, limitReached: false, failed: false };
		try {
			const [application, resume] = await Promise.all([
				applicationService.getById({ id: applicationId, userId }),
				resumeService.getById({ id: resumeId, userId }),
			]);
			const stream = await draftLetterBody({
				userId,
				application,
				resume,
				variant: "draft",
				includeProvenance: true,
				signal,
			});
			let text = "";
			const ids: string[] = [];
			for await (const part of stream) {
				if (typeof part === "string") text += part;
				else ids.push(part.aiOperationId);
			}
			signal.throwIfAborted();
			if (text.trim()) result.letter = { text: text.trim(), aiOperationIds: ids };
		} catch (error) {
			if (isLimit(error)) result.limitReached = true;
			else result.failed = true;
		}
		if (result.limitReached) return result;
		try {
			const tailoring = await reviewApplicationResume({ userId, id: applicationId, signal });
			result.tailoring = {
				resumeId: tailoring.resumeId,
				threadId: tailoring.conversation?.thread.id ?? null,
			};
		} catch (error) {
			if (isLimit(error)) result.limitReached = true;
			else result.failed = true;
		}
		return result;
	},
};
