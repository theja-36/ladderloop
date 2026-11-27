import type { ReactElement } from "react";
import { describe, expect, it } from "vite-plus/test";
import { render } from "react-email";
import { APP_NAME } from "@reactive-resume/utils/brand";
import { confirmNewEmail, resetPasswordEmail, verifyEmail, verifyEmailChange } from "./auth";
import catalog from "./auth-catalog.json";

// Every account email in every shipped locale renders locally (no mail is sent), carries lol's name, keeps its link
// exactly once in the plain-text part, and leaks no placeholder or upstream name. A translation that is still English
// is allowed here: this checks rendering, not translation quality (docs/progress.md: translations are incomplete).

const url = "https://lol.example.test/api/auth/verify-email?token=synthetic.token&callbackURL=%2Fdashboard";
const locales = Object.keys(catalog as Record<string, unknown>);
const builders = { verifyEmail, resetPasswordEmail, confirmNewEmail, verifyEmailChange } as const;

describe("account emails across locales", () => {
	it("covers more than the English catalog", () => {
		expect(locales.length).toBeGreaterThan(5);
	});

	for (const locale of locales) {
		for (const [name, build] of Object.entries(builders)) {
			it(`${name} renders for ${locale}`, async () => {
				const email = (
					build as (input: { url: string; locale: string; previousEmail: string; newEmail: string }) => {
						subject: string;
						react: ReactElement;
						text: string;
					}
				)({
					url,
					locale,
					previousEmail: "old@example.test",
					newEmail: "new@example.test",
				});
				const html = await render(email.react);
				for (const part of [email.subject, email.text, html]) {
					expect(part).not.toMatch(/\{appName\}|\{url\}|\{\w+\}|undefined|\[object Object\]/);
					expect(part).not.toMatch(/Reactive Resume|rxresu\.me/i);
				}
				expect(email.subject.trim().length).toBeGreaterThan(0);
				expect(email.text.split(url)).toHaveLength(2);
				expect(html).toContain(url.replaceAll("&", "&amp;"));
				expect(html + email.text).toContain(APP_NAME);
			});
		}
	}
});
