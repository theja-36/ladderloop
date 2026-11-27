import { describe, expect, it } from "vite-plus/test";
import { FORM_FILL_SCRIPT, isSensitiveQuestion, SENSITIVE_FIELD_PATTERN } from "./form-fill";

describe("questions the helper never fills", () => {
	it("refuses legal, pay, demographic, identity and consent questions", () => {
		for (const question of [
			"Are you legally authorized to work in the United States?",
			"Do you require visa sponsorship?",
			"Expected salary",
			"Desired pay",
			"Gender",
			"What are your pronouns?",
			"Veteran status",
			"Do you have a disability?",
			"Date of birth",
			"job_application[disability_status]",
			"Have you ever been convicted of a felony?",
			"I agree to the terms",
			"National Insurance number",
			"right_to_work",
		])
			expect(isSensitiveQuestion(question), question).toBe(true);
	});

	it("leaves ordinary questions alone", () => {
		for (const question of [
			"Why this role?",
			"First name",
			"Email",
			"Tell us about a time you disagreed with a teammate",
			"Message to the hiring team",
			"job_application[first_name]",
			"What page of our site did you like?",
		])
			expect(isSensitiveQuestion(question), question).toBe(false);
	});

	it("carries the same pattern into the script that runs on the page", () => {
		expect(FORM_FILL_SCRIPT).toContain(JSON.stringify(SENSITIVE_FIELD_PATTERN));
		// The script has to parse as written.
		expect(() => new Function(FORM_FILL_SCRIPT)).not.toThrow();
		expect(FORM_FILL_SCRIPT).not.toMatch(/\.(?:requestSubmit|submit|click)\s*\(/);
	});
});
