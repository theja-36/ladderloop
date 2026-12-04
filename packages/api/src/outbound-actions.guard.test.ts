import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";

/**
 * D-037, narrowed by D-084 and D-085: nothing is submitted on a person's behalf, except an application to an employer
 * that asks for applications by email, and one follow-up, both from the person's own Gmail under a stored consent. This test fails when a new place that can send
 * email or submit an application appears, so adding one is a deliberate act that must also add that mechanism (or
 * update this list in the same change, where a reviewer will see it).
 */
const root = fileURLToPath(new URL("../../../", import.meta.url));
const SKIP = new Set([
	"node_modules",
	"dist",
	".git",
	"locales",
	"third_party",
	"coverage",
	"test-results",
	"playwright-report",
]);

function walk(directory: string, files: string[] = []): string[] {
	for (const name of readdirSync(directory)) {
		if (SKIP.has(name)) continue;
		const path = join(directory, name);
		const stat = statSync(path);
		if (stat.isDirectory()) walk(path, files);
		else if (/\.(ts|tsx|mjs)$/.test(name) && !/\.(test|spec|integration\.test)\.(ts|tsx|mjs)$/.test(name))
			files.push(path);
	}
	return files;
}

const sources = ["packages", "apps/server/src", "apps/web/src"].flatMap((dir) => walk(join(root, dir)));
const read = (file: string) => readFileSync(file, "utf8");

describe("outbound actions stay limited to what is approved", () => {
	it("sends email only from the transport, account authentication, the person's own career reminders and opt-in digests", () => {
		const senders = sources
			.filter((file) =>
				/\bsendMail\(|\bsendEmail\(|\bsendCareerNotification\(|\bsendDigestMail\(|from "nodemailer"/.test(read(file)),
			)
			.map((file) => relative(root, file))
			.sort();
		expect(senders).toEqual([
			"packages/api/src/features/career/jobs.ts", // the person's own schedule reminders, to their verified address
			"packages/api/src/features/listings/digest-email.ts", // opt-in saved-search digests, to the account's own address
			"packages/auth/src/config.ts", // sign-in, verification and password emails
			"packages/email/src/transport.ts", // the one SMTP transport
		]);
	});

	it("sends to employers only from the person's own Gmail, and only under their stored consent (D-084, D-085)", () => {
		// Server code only: the web app's chat screens have their own, unrelated sendMessage.
		const callers = sources
			.filter((file) => !relative(root, file).startsWith("apps/web") && /\bsendMessage\(/.test(read(file)))
			.map((file) => relative(root, file))
			.sort();
		expect(callers).toEqual([
			"packages/api/src/features/autopilot/mail-jobs.ts", // one follow-up per application, followUp.consentAt
			"packages/api/src/features/autopilot/send.ts", // an application to an apply-by-email address, autoSend.consentAt
			"packages/api/src/features/mail/gmail.ts", // the Gmail API call itself
		]);
		const send = read(join(root, "packages/api/src/features/autopilot/send.ts"));
		expect(send).toMatch(/autoSend\.consentAt/);
		expect(send).toMatch(/applyByEmail\(/);
		expect(send).toMatch(/passesThresholds\(/);
		const followUps = read(join(root, "packages/api/src/features/autopilot/mail-jobs.ts"));
		expect(followUps).toMatch(/followUp\.consentAt/);
		expect(followUps).toMatch(/settings\.paused/);
		// Nothing fills an employer's form or signs in to a job board.
		const boards = sources.filter(
			(file) => /playwright|puppeteer|selenium/i.test(read(file)) && file.includes("packages/api"),
		);
		expect(boards.map((file) => relative(root, file))).toEqual([]);
	});

	it("has no way to send an application, follow-up or message to an employer", () => {
		const forbidden =
			/submitToEmployer|autoApply|auto_apply|sendFollowUp|sendFollowup|emailEmployer|messageRecruiter|sendApplication/i;
		const hits = sources.filter((file) => forbidden.test(read(file))).map((file) => relative(root, file));
		expect(hits).toEqual([]);
	});

	it('keeps "submitApplication" to the record of what the person says they sent themselves', () => {
		// It writes the person's own answers and stage into their application. It does no network or mail I/O.
		const files = sources
			.filter((file) => /\bsubmitApplication\b/.test(read(file)))
			.map((file) => relative(root, file))
			.sort();
		expect(files).toEqual([
			"apps/web/src/features/career/workspace/apply.tsx",
			"packages/api/src/features/career/router.ts",
			"packages/api/src/features/career/service.ts",
			"packages/schema/src/applications/stage-baselines.ts",
		]);
		const service = read(join(root, "packages/api/src/features/career/service.ts"));
		const body = service.slice(service.indexOf("submitApplication: ("), service.indexOf("snapshotAnswers:"));
		expect(body).not.toMatch(/fetch\(|sendMail|sendEmail|http/);
	});

	it("has no application_action or approval table yet, so nothing can claim an approved send", () => {
		const schema = sources
			.filter((file) => file.includes("packages/db/src/schema"))
			.map(read)
			.join("\n");
		expect(schema).not.toMatch(/application_action|applicationAction|approval_ledger/);
	});

	it("never builds a recipient for outbound mail from a listing, a posting or a pasted address", () => {
		const digest = read(join(root, "packages/api/src/features/listings/digest-email.ts"));
		// The only address read is the account's own, joined from the user table.
		expect(digest.match(/tables\.user\.email\b/g)?.length).toBe(1);
		expect(digest).not.toMatch(/listing\.(email|contact)|applyUrl/);
	});
	it("keeps autopilot to preparing: no network, no mail, no approve or take, and no approve-all route (D-077, D-082)", () => {
		const autopilot = sources.filter((file) => file.includes("packages/api/src/features/autopilot/"));
		expect(autopilot.length).toBeGreaterThan(5);
		for (const file of autopilot) {
			const code = read(file).replace(/\/\*[\s\S]*?\*\/|(^|[^:])\/\/.*$/gm, "$1");
			expect(code, relative(root, file)).not.toMatch(
				/\bfetch\(|\bsendMail\(|\bsendDigestMail\(|\bnodemailer\b|applyQueue\.(approve|take|release)\b|approvedAt:\s*(now|new )/,
			);
		}
		const router = read(join(root, "packages/api/src/features/autopilot/router.ts"));
		const paths = [...router.matchAll(/path:\s*"([^"]+)"/g)].map((match) => match[1]);
		expect(paths.length).toBeGreaterThan(8);
		for (const path of paths) expect(path).not.toMatch(/approve|submit|take|bulk|all/i);
		// No mail path of its own: instant alerts reuse the digest delivery rows and sender.
		const alerts = read(join(root, "packages/api/src/features/listings/alerts.ts"));
		expect(alerts).not.toMatch(/\bfetch\(|\bsendMail\(|\bsendDigestMail\(|nodemailer/);
	});
});
