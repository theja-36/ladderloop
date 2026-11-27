import type { LanguageModelMiddleware } from "ai";
import { aiRequestTrace, recordAiTokens } from "./usage";

/** Records the provider's token counts, and only the counts, for both whole and streamed replies. */
export const aiUsageMiddleware: LanguageModelMiddleware = {
	wrapGenerate: async ({ doGenerate }) => {
		const trace: { id?: string } = {};
		const result = await aiRequestTrace.run(trace, async () => await doGenerate());
		if (trace.id) await recordAiTokens(trace.id, result.usage?.inputTokens.total, result.usage?.outputTokens.total);
		return result;
	},
	wrapStream: async ({ doStream }) => {
		const trace: { id?: string } = {};
		const { stream, ...rest } = await aiRequestTrace.run(trace, async () => await doStream());
		type Part = typeof stream extends ReadableStream<infer P> ? P : never;
		return {
			...rest,
			stream: stream.pipeThrough(
				new TransformStream<Part, Part>({
					async transform(part, controller) {
						if (part.type === "finish" && trace.id)
							await recordAiTokens(trace.id, part.usage?.inputTokens.total, part.usage?.outputTokens.total);
						controller.enqueue(part);
					},
				}),
			),
		};
	},
};
