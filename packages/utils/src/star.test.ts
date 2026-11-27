import { describe, expect, it } from "vite-plus/test";
import { answerShape } from "./star";

describe("the shape of a practice answer", () => {
	it("finds a situation, an action and a result", () => {
		const shape = answerShape(
			"During my second year our society had no sign-up record. I built a shared sheet and I asked each lead to use it, which meant we stopped losing names.",
		);
		expect(shape).toMatchObject({ situation: true, action: true, result: true, length: "short" });
	});

	it("says what it didn't find rather than guessing", () => {
		expect(answerShape("I am a hard worker and I would be great.")).toMatchObject({
			situation: false,
			action: false,
			result: false,
		});
		expect(answerShape("")).toMatchObject({ words: 0, length: "short" });
		expect(answerShape("word ".repeat(300))).toMatchObject({ length: "long" });
		expect(answerShape("word ".repeat(120))).toMatchObject({ length: "ok" });
	});
});
