import type { ApplicationPacket } from "./autofill";
import { describe, expect, it } from "vite-plus/test";
import { packetFillSheet, readFillSheet, sheetFillPlan } from "./autofill";

const approvedAt = "2026-11-27T10:00:00.000Z";
const packet = (targetUrl: string, answers: [string, string][] = []): ApplicationPacket => ({
	format: "reactive-resume-application-packet",
	version: 1,
	approvedAt,
	review: {
		selection: { applicationId: "a1", targetUrl, includeContact: true, answerIds: [], letterWords: null },
		fingerprint: "a".repeat(64),
		application: { id: "a1", company: "Fictional Tools", role: "Engineer" },
		contact: { givenName: "Maya", familyName: "Chen", email: "maya@example.test", phone: "" },
		profileRevision: "p1",
		profileReviewedAt: approvedAt,
		experience: "Fictional Tools, Engineer",
		letterText: "",
		answers: answers.map(([question, answer], index) => ({
			id: `answer-${index}`,
			revision: 1,
			question,
			answer,
			source: "manual",
			scope: "application",
			reviewedAt: approvedAt,
		})),
		documents: [],
	},
	documents: [],
});

describe("the fill sheet", () => {
	it("holds the reviewed text, leaves sensitive questions and empty values out, and names what it left", () => {
		const made = packetFillSheet(
			packet("https://jobs.lever.co/fictional/role/apply", [
				["Why this role?", "I build accessible tools."],
				["Do you need visa sponsorship?", "No"],
				["Salary expectation", "90000"],
			]),
		);
		expect(made?.sheet.fields.map((field) => field.label)).toEqual([
			"Full name",
			"Email",
			"Work history",
			"Why this role?",
		]);
		expect(made?.leftOut).toEqual(["Do you need visa sponsorship?", "Salary expectation"]);
		expect(JSON.stringify(made?.sheet)).not.toContain("90000");
		expect(made?.sheet).not.toHaveProperty("files");
	});

	it("has no sheet for a site lol has no field list for, including a lookalike address", () => {
		expect(packetFillSheet(packet("https://example.com/apply"))).toBeNull();
		expect(packetFillSheet(packet("https://jobs.lever.co.attacker.example/apply"))).toBeNull();
	});

	it("reads back only an exact sheet from the last day", () => {
		const sheet = packetFillSheet(packet("https://jobs.ashbyhq.com/fictional/role"))?.sheet;
		const text = JSON.stringify(sheet);
		const now = Date.parse(approvedAt) + 3_600_000;
		expect(readFillSheet(text, now)).toEqual({ sheet });
		expect(readFillSheet(text, Date.parse(approvedAt) + 25 * 3_600_000)).toEqual({ problem: "expired" });
		expect(readFillSheet(text, Date.parse(approvedAt) - 3_600_000)).toEqual({ problem: "expired" });
		expect(readFillSheet(JSON.stringify({ ...sheet, files: [] }), now)).toEqual({ problem: "unreadable" });
		expect(readFillSheet("{", now)).toEqual({ problem: "unreadable" });
		if (!sheet) throw new Error("Missing sheet");
		expect(sheetFillPlan(sheet, { dryRun: true, notify: false })).toMatchObject({
			targetUrl: "https://jobs.ashbyhq.com/fictional/role",
			files: [],
			dryRun: true,
			notify: false,
		});
	});
});
