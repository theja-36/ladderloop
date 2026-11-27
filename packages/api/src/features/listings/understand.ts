/**
 * Turns a sentence such as "remote data internships in London posted this week" into filters the person can see and
 * correct before anything is applied. Rules do it by default. A local model may do it when the operator runs one;
 * a paid model never does (docs/strategy/ai-architecture.md). Nothing here searches or saves.
 */
import type { LocalAiState } from "../ai/routing";
import type { ListingQuery } from "@reactive-resume/schema/listings";
import { createHash } from "node:crypto";
import { generateText, wrapLanguageModel } from "ai";
import { createOllama } from "ollama-ai-provider-v2";
import { safetySystemPrompt } from "@reactive-resume/ai/prompts";
import { AI_TASK_POLICY } from "@reactive-resume/ai/task-policy";
import { db } from "@reactive-resume/db/client";
import { aiRequest } from "@reactive-resume/db/schema";
import { env } from "@reactive-resume/env/server";
import { generateId } from "@reactive-resume/utils/string";
import { dataBlock } from "../ai/data-block";
import { localAiState } from "../ai/routing";
import { groundModelQuery, MAX_UNDERSTAND_CHARS, understandWithRules } from "./understand-rules";

export type Understanding = {
	engine: "rules" | "local-model";
	/** Why the local model was not used, when rules answered instead. */
	localState: LocalAiState | "failed";
	query: ListingQuery;
};

// ---- Local model ----

const SYSTEM = [
	"Turn the search sentence into JSON filters. Reply with one JSON object and nothing else.",
	'Allowed keys: roles (array), kind ("job"|"internship"), countries (ISO 3166-1 alpha-2), cities (array),',
	'arrangements ("remote"|"hybrid"|"onsite"), employmentTypes, experienceLevel',
	'("student"|"recent-graduate"|"early-career"|"experienced"), sponsorship ("offers"), postedWithinDays (number).',
	"Leave out every key the sentence does not state. Never guess a country, a visa need or an experience level.",
].join(" ");

const CACHE_TTL_MS = 10 * 60_000;
const CACHE_MAX = 500;
const cache = new Map<string, { at: number; query: ListingQuery }>();
export const clearUnderstandCache = () => cache.clear();

/** Keyed by account and a hash, so no one reads another's result and no sentence is held as a key. */
const cacheKey = (userId: string, model: string, text: string) =>
	createHash("sha256")
		.update(JSON.stringify([userId, model, text]))
		.digest("hex");

async function askLocalModel(userId: string, text: string, signal: AbortSignal | undefined) {
	const baseURL = env.AI_LOCAL_BASE_URL as string;
	const model = env.AI_LOCAL_MODEL as string;
	const timeout = AbortSignal.timeout(AI_TASK_POLICY["query-understanding"].timeoutMs);
	const { text: reply } = await generateText({
		model: wrapLanguageModel({
			model: createOllama({
				name: "ollama",
				baseURL,
				// A redirect could carry the sentence somewhere the operator didn't declare as local.
				fetch: (url, init) => fetch(url, { ...init, redirect: "error" }),
			}).languageModel(model),
			middleware: {
				// Counts only: the sentence and the reply are not stored.
				wrapGenerate: async ({ doGenerate }) => {
					const result = await doGenerate();
					await db.insert(aiRequest).values({
						userId,
						operationId: generateId(),
						action: "query-understanding",
						providerId: "local",
						label: "Local model",
						provider: "ollama",
						model,
						isLocal: true,
						inputTokens: result.usage?.inputTokens.total ?? null,
						outputTokens: result.usage?.outputTokens.total ?? null,
					});
					return result;
				},
			},
		}),
		maxRetries: 0,
		maxOutputTokens: AI_TASK_POLICY["query-understanding"].expectedOutputTokens,
		abortSignal: signal ? AbortSignal.any([signal, timeout]) : timeout,
		system: `${safetySystemPrompt}\n\n${SYSTEM}`,
		messages: [{ role: "user", content: dataBlock("SEARCH_SENTENCE", text) }],
	});
	const start = reply.indexOf("{");
	const end = reply.lastIndexOf("}");
	if (start === -1 || end < start) throw new Error("NO_JSON");
	return groundModelQuery(JSON.parse(reply.slice(start, end + 1)), text);
}

export async function understandSearch(userId: string, input: string, signal?: AbortSignal): Promise<Understanding> {
	const text = input.trim().slice(0, MAX_UNDERSTAND_CHARS);
	const state = await localAiState();
	if (state !== "ready") return { engine: "rules", localState: state, query: understandWithRules(text) };

	const key = cacheKey(userId, env.AI_LOCAL_MODEL as string, text);
	const held = cache.get(key);
	if (held && Date.now() - held.at < CACHE_TTL_MS)
		return { engine: "local-model", localState: "ready", query: held.query };

	try {
		const query = await askLocalModel(userId, text, signal);
		if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
		cache.set(key, { at: Date.now(), query });
		return { engine: "local-model", localState: "ready", query };
	} catch (error) {
		signal?.throwIfAborted();
		// The sentence stays out of the log: only the kind of failure is recorded.
		console.error("Local query understanding failed", error instanceof Error ? error.name : "unknown");
		return { engine: "rules", localState: "failed", query: understandWithRules(text) };
	}
}
