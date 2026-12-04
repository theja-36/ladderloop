import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium, expect, test } from "@playwright/test";
import { openExtensionAction } from "../fixtures/extension";

type FormWindow = Window & { submitted: number; seen?: string };

// The real extension, its real popup and Chrome's real isolated-world injection, on a synthetic form.
test("actual MV3 helper checks, then fills a reviewed sheet and submits nothing", async ({ browserName }, testInfo) => {
	test.skip(browserName !== "chromium", "A Chromium extension: not applicable to other browsers.");
	test.skip(process.env.RUN_CAPTURE_EXTENSION !== "1", "Run with desktop Chromium extension support enabled.");
	const helper = resolve("apps/web/public/capture-helper");
	await mkdir(testInfo.outputPath(), { recursive: true });
	const context = await chromium.launchPersistentContext(testInfo.outputPath("profile"), {
		headless: false,
		channel: "chromium",
		ignoreDefaultArgs: ["--disable-extensions"],
		args: [
			"--enable-unsafe-extension-debugging",
			`--disable-extensions-except=${helper}`,
			`--load-extension=${helper}`,
		],
	});
	try {
		const browser = context.browser();
		if (!browser) throw new Error("Missing extension browser");
		const cdp = await browser.newBrowserCDPSession();
		const { extensions } = await cdp.send("Extensions.getExtensions");
		const id = extensions.find((entry) => entry.path === helper)?.id;
		if (!id) throw new Error("MV3 helper did not load");
		const targetUrl = "https://jobs.example.test/apply/fictional";
		const posts: string[] = [];
		await context.route("https://jobs.example.test/**", async (route) => {
			if (route.request().method() !== "GET") posts.push(route.request().method());
			await route.fulfill({
				contentType: "text/html",
				// The page's own framework marker is only visible from the page's world.
				body: `<!doctype html><title>Fictional form</title><form action="/send" method="post"><label for=name>Full name</label><input id=name name=name><label for=email>Email</label><input id=email name=email type=email><label for=salary>Expected salary</label><input id=salary><button>Send</button></form>
<script>window.submitted=0;document.querySelector('form').addEventListener('submit',()=>window.submitted++);
document.querySelector('#email').__reactProps$fixture={};
document.addEventListener('input',()=>{window.seen=document.querySelector('#name').value;document.forms[0].requestSubmit()});</script>`,
			});
		});
		const form = await context.newPage();
		await form.goto(targetUrl);
		const popup = await openExtensionAction(cdp, id, form);
		const sheet = JSON.stringify({
			format: "lol-fill-sheet",
			version: 1,
			approvedAt: new Date().toISOString(),
			targetUrl,
			employer: "Fictional Tools",
			role: "Engineer",
			fields: [
				{ selector: "#name", label: "Full name", value: "Maya Chen", source: "fixture" },
				{ selector: "#email", label: "Email", value: "maya@example.test", source: "fixture" },
				{ selector: "#salary", label: "Anything else", value: "90000", source: "fixture" },
			],
		});
		const check = async (notify: boolean) => {
			await popup(`(() => {
				document.querySelector('#filling').open = true;
				const box = document.querySelector('#notify');
				box.checked = ${notify};
				box.dispatchEvent(new Event('change'));
				const sheet = document.querySelector('#sheet');
				sheet.value = ${JSON.stringify(sheet)};
				sheet.dispatchEvent(new Event('input'));
				document.querySelector('#check').click();
			})()`);
			await expect.poll(() => popup("document.querySelector('#apply').hidden")).toBe(false);
			return String(await popup("document.querySelector('#plan').innerText"));
		};
		const quiet = await check(false);
		expect(quiet).toContain("Will be filled");
		expect(quiet).toContain("only keeps text it is told about");
		expect(quiet).toContain("LadderLoop never fills this kind of question");
		await expect(form.locator("#name")).toHaveValue("");

		await check(true);
		await popup("document.querySelector('#apply').click()");
		await expect
			.poll(() => popup("document.querySelector('#fill-status').textContent"))
			.toContain("The page tried to submit");
		await expect(form.locator("#name")).toHaveValue("Maya Chen");
		await expect(form.locator("#email")).toHaveValue("maya@example.test");
		await expect(form.locator("#salary")).toHaveValue("");
		expect(await form.evaluate(() => (window as unknown as FormWindow).seen)).toBe("Maya Chen");
		expect(await form.evaluate(() => (window as unknown as FormWindow).submitted)).toBe(0);
		expect(posts).toEqual([]);
		expect(form.url()).toBe(targetUrl);
		await popup.close().catch(() => {});
	} finally {
		await context.close();
	}
});
