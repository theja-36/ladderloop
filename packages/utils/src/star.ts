/**
 * A rough look at the shape of a practice answer: is there a situation, something the speaker did, and what came of it,
 * at a length that can be said aloud in about 90 seconds. Word patterns in English only. It reads structure, not
 * quality or truth, and a good answer can miss every pattern.
 */
const SITUATION =
	/\b(?:when|while|during|at (?:my|the|a|an)|in (?:my|the|a|an)|last (?:year|summer|term|semester|month)|we (?:were|had|needed)|there (?:was|were)|our (?:team|group|project|course|society))\b/i;
const ACTION =
	/\bI(?:'d| had)?\s+(?:\w+ly\s+)?(?:\w+ed|built|made|wrote|led|ran|took|set|gave|found|met|taught|spoke|chose|began|held|kept|brought|drew|did|sent|put|split|got|saw|sat|read|won)\b/;
const RESULT =
	/\b(?:as a result|result(?:ed|ing)?|so that|which (?:meant|led|let|cut|saved|made|helped)|in the end|afterwards|since then|outcome|we (?:finished|shipped|won|passed|delivered|reached)|(?:reduced|increased|improved|saved|cut|raised|grew)\b|I learn(?:ed|t))/i;

/** Roughly 90 seconds spoken. */
export const ANSWER_WORDS = { min: 80, max: 260 } as const;

export function answerShape(answer: string) {
	const words = answer.trim() ? answer.trim().split(/\s+/).length : 0;
	return {
		words,
		situation: SITUATION.test(answer),
		action: ACTION.test(answer),
		result: RESULT.test(answer),
		length:
			words < ANSWER_WORDS.min ? ("short" as const) : words > ANSWER_WORDS.max ? ("long" as const) : ("ok" as const),
	};
}
