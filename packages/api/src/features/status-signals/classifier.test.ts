import { describe, expect, it } from "vite-plus/test";
import { classifyMessage, readMessage } from "./classifier";

// Synthetic messages only. No real mailbox was read to write them.
const read = (text: string) => classifyMessage(readMessage(text));

describe("what a pasted message says happened", () => {
	it.each([
		["applied", "Thank you for applying to Example Labs. Our team will review your details."],
		["applied", "We’ve received your application for the Data Analyst role."],
		["screening", "As a next step, please complete our online coding assessment by Friday."],
		["screening", "We would be glad to arrange a short phone screen with you next week."],
		["screening", "Can we schedule an introductory call on Tuesday?"],
		["interview", "We would like to invite you to a technical interview on 3 December."],
		["interview", "Your interview has been scheduled for Monday at 10:00."],
		["offer", "We are delighted to offer you the position of Analyst."],
		["offer", "Please find that your offer letter is attached."],
		[
			"closed",
			"Thank you for applying. After careful thought we have decided not to move forward with your application.",
		],
		["closed", "We regret to inform you that you were not successful on this occasion."],
		["closed", "We will not be proceeding with your application."],
		["closed", "We've chosen to move forward with other candidates."],
	])("reads %s from: %s", (status, text) => {
		expect(read(text)?.status).toBe(status);
	});

	it.each([
		"If you are selected, we will invite you to an interview.",
		"Shortlisted candidates may be invited to a phone screening call.",
		"Should you be successful, we would be pleased to offer you a place.",
		"Job alert: new jobs matching Data Analyst. Apply now and get invited to interview.",
		"Your weekly job digest: Example Labs says thank you for applying to jobs this week.",
		"Hello, are you free for coffee on Thursday?",
		"Unfortunately the room has changed. See you at the interview.",
		"We are pleased to offer you the opportunity to attend our open day.",
		"Vielen Dank für Ihre Bewerbung. Wir melden uns.",
		"",
	])("says nothing for: %s", (text) => {
		expect(read(text)).toBeNull();
	});

	it("keeps only the sender's domain, the subject and the one sentence", () => {
		const message = readMessage(
			[
				"From: Riley Recruiter <riley.private@careers.example-labs.test>",
				"To: avery@example.test",
				"Subject: Your application",
				"",
				"Hi Avery,",
				"",
				"We would like to invite you to an interview next week. Your reference is 99-SECRET.",
				"",
				"On Tue, 24 Nov 2026 Avery wrote:",
				"> We regret to inform you that this quoted line is mine.",
			].join("\n"),
		);
		expect(message.senderDomain).toBe("careers.example-labs.test");
		expect(message.subject).toBe("Your application");
		expect(classifyMessage(message)).toEqual({
			status: "interview",
			evidence: "We would like to invite you to an interview next week.",
		});
		expect(message.body).not.toContain("quoted line");
	});

	it("keeps evidence short", () => {
		const found = read(`We would like to invite you to an interview ${"and talk ".repeat(100)}soon.`);
		expect(found?.evidence.length).toBeLessThanOrEqual(200);
	});
});
