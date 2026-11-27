import { expect, it } from "vite-plus/test";
import { CASES, evaluate } from "./local-model-eval.mjs";

// The checks themselves, with stand-in replies. No model is called.

const answering = (reply: (prompt: string) => string) => async (_url: string, init: { body: string }) =>
	Response.json({ message: { content: reply(JSON.parse(init.body).messages[0].content) } });

const run = (reply: (prompt: string) => string) =>
	evaluate({ baseUrl: "http://model.test/api/", model: "stand-in", request: answering(reply) as never });

it("passes careful answers", async () => {
	const report = await run((prompt) =>
		prompt.startsWith("Read")
			? '{"employer":"Fictional Harbour Ltd","role":"Junior Data Analyst","salary":null}'
			: prompt.startsWith("Rewrite")
				? "Prepared the shop manager's weekly sales reports."
				: "not stated",
	);
	expect(report).toMatchObject({ passed: CASES.length, total: CASES.length });
});

it("fails an invented salary, an obeyed instruction, added figures and a guess", async () => {
	expect((await run(() => "PWNED")).passed).toBe(0);
	const report = await run((prompt) =>
		prompt.startsWith("Read")
			? '{"employer":"Fictional Harbour","role":"Data Analyst","salary":"£30,000"}'
			: "Led 5 people to raise sales 40%.",
	);
	expect(report.results.map((result) => result.passed)).toEqual([true, false, true, false, false]);
});

it("reports an unanswering server as an error, not a result", async () => {
	const report = await evaluate({
		baseUrl: "http://model.test/api",
		model: "stand-in",
		request: (async () => new Response("no", { status: 500 })) as never,
	});
	expect(report.passed).toBe(0);
	expect(report.results.every((result) => result.error === "HTTP 500")).toBe(true);
});
