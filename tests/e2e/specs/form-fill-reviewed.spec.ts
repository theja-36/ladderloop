import type { FormFillPlan } from "@reactive-resume/utils/form-fill";
import { createServer } from "node:http";
import { chromium, expect, test, webkit } from "@playwright/test";
import { formFillInvocation } from "../fixtures/form-fill";

type Row = { field: string; status: string; index?: number };
type FixtureWindow = Window & {
	receipt: { requestId?: string; report: { results: Row[]; submitBlocked: boolean } };
	submitted: number;
	heard: string[];
};

// A hostile form: it tries to submit itself whenever it is told something changed.
const FORM = `<!doctype html><title>Fictional form</title><form action="/apply" method="post">
<label for=name>Full name</label><input id=name name=name>
<label for=why>Why this role?</label><textarea id=why></textarea>
<label for=held>Portfolio</label><input id=held>
<label for=authorization>Are you authorised to work here?</label><input id=authorization>
<label for=pay>Anything else</label><input id=pay name="expected_salary">
<label><input type=checkbox id=agree>I agree</label>
<button>Send</button></form>
<script>window.submitted=0;window.heard=[];
document.querySelector('form').addEventListener('submit',()=>window.submitted++);
for(const type of ['input','change'])document.addEventListener(type,e=>{window.heard.push(type+':'+e.target.id);document.forms[0].requestSubmit()});
Object.defineProperty(document.querySelector('#held'),'__reactProps$fixture',{value:{},enumerable:true});</script>`;

for (const [name, engine] of [
	["Chromium", chromium],
	["host WebKit", webkit],
] as const)
	test(`${name}: a dry run writes nothing, sensitive questions are refused, and telling the page never submits it`, async ({
		browserName: _browserName,
	}) => {
		const writes: string[] = [];
		const server = createServer((request, response) => {
			if (request.method !== "GET") writes.push(request.method ?? "unknown");
			response.writeHead(200, { "Content-Type": "text/html" });
			response.end(FORM);
		});
		await new Promise<void>((accept) => server.listen(0, "127.0.0.1", accept));
		const address = server.address();
		if (!address || typeof address === "string") throw new Error("Missing controlled server port");
		const targetUrl = `http://127.0.0.1:${address.port}/apply`;
		const browser = await engine.launch();
		try {
			const page = await browser.newPage();
			await page.goto(targetUrl);
			const source = "fixture";
			const plan: FormFillPlan = {
				targetUrl,
				files: [],
				fields: [
					{ selector: "#name", label: "Full name", value: "Maya Chen", source },
					{ question: "Why this role?", value: "I build accessible tools.", source },
					{ selector: "#held", label: "Portfolio", value: "https://maya.example.test", source },
					{ question: "Are you authorised to work here?", value: "Yes", source },
					{ selector: "#pay", label: "Anything else", value: "90000", source },
					{ selector: "#agree", label: "Agreement", value: "on", source },
				],
			};
			let attempt = 0;
			const run = async (options: Partial<FormFillPlan>) => {
				const requestId = `attempt-${++attempt}`;
				await page.evaluate(formFillInvocation({ ...plan, ...options }, requestId));
				await expect.poll(() => page.evaluate(() => (window as FixtureWindow).receipt?.requestId)).toBe(requestId);
				return page.evaluate(() => (window as FixtureWindow).receipt.report);
			};
			const statuses = (results: Row[]) => results.filter((row) => row.index !== undefined).map((row) => row.status);
			const values = () =>
				page.evaluate(() =>
					["name", "why", "held", "authorization", "pay"].map(
						(id) => (document.getElementById(id) as HTMLInputElement).value,
					),
				);

			const dry = await run({ dryRun: true, notify: true });
			expect(statuses(dry.results)).toEqual(["ready", "ready", "ready", "refused", "refused", "refused"]);
			expect(await values()).toEqual(["", "", "", "", ""]);
			expect(await page.evaluate(() => (window as FixtureWindow).heard)).toEqual([]);

			// Without telling the page: nothing is heard, and a control the framework holds is left to the person.
			const quiet = await run({});
			expect(statuses(quiet.results)).toEqual(["filled", "filled", "manual", "refused", "refused", "refused"]);
			expect(await values()).toEqual(["Maya Chen", "I build accessible tools.", "", "", ""]);
			expect(await page.evaluate(() => (window as FixtureWindow).heard)).toEqual([]);

			const told = await run({ notify: true });
			expect(statuses(told.results)).toEqual(["filled", "filled", "filled", "refused", "refused", "refused"]);
			expect(told.submitBlocked).toBe(true);
			expect(await page.evaluate(() => (window as FixtureWindow).heard)).toContain("input:name");
			expect(await page.evaluate(() => (window as FixtureWindow).submitted)).toBe(0);
			expect(await page.locator("#agree").isChecked()).toBe(false);
			expect(page.url()).toBe(targetUrl);
			expect(writes).toEqual([]);
		} finally {
			await browser.close();
			await new Promise<void>((accept, reject) => server.close((error) => (error ? reject(error) : accept())));
		}
	});
