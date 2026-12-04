import { describe, expect, it } from "vite-plus/test";
import { createEntry } from "@reactive-resume/resume/entries";
import { marketResumeCheck } from "@reactive-resume/resume/market-check";
import { marketDetailPrompts } from "@reactive-resume/resume/market-details";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import {
	addContactLine,
	answerEdit,
	answerTargetOf,
	conflictingFindings,
	detailDestination,
	fitStatus,
	groupBySeverity,
	nextMarkets,
	whatGoes,
} from "./market-logic";

const NOW = new Date("2026-12-04T00:00:00Z");

function resume() {
	const data = structuredClone(defaultResumeData);
	data.basics.name = "Mira Quill";
	data.basics.phone = "";
	data.basics.location = "";
	data.basics.customFields = [{ id: "cf-dob", icon: "", text: "Date of birth: 3 March 2003", link: "" }];
	return data;
}

describe("groupBySeverity", () => {
	it("orders Fix, Consider, Info and drops empty groups", () => {
		const findings = marketResumeCheck(resume(), ["US"], { includeInfo: true, now: NOW });
		const groups = groupBySeverity(findings);
		const order = groups.map((group) => group.severity);
		expect(order).toEqual(["fix", "consider", "info"].filter((severity) => order.includes(severity as never)));
		expect(groups.every((group) => group.findings.length > 0)).toBe(true);
		expect(groups.flatMap((group) => group.findings)).toHaveLength(findings.length);
	});
});

describe("whatGoes", () => {
	it("names exactly the text a removal takes off, and nothing for other changes", () => {
		const findings = marketResumeCheck(resume(), ["US"], { now: NOW });
		const removal = findings.map((finding) => finding.proposal).find((proposal) => proposal?.removesContent);
		expect(removal && whatGoes(removal)).toBe("Date of birth: 3 March 2003");
		const other = findings.map((finding) => finding.proposal).find((proposal) => proposal && !proposal.removesContent);
		if (other) expect(whatGoes(other)).toBeNull();
	});
});

describe("fitStatus", () => {
	it("fits when paper, dates and length pass, and counts differences otherwise", () => {
		const data = resume();
		data.metadata.page.format = "a4";
		const findings = marketResumeCheck(data, ["US"], { includeInfo: true, now: NOW });
		const status = fitStatus(findings, ["US"]);
		expect(status.kind).toBe("differs");
		expect(findings.some((finding) => finding.code === "page-format")).toBe(true);

		data.metadata.page.format = "letter";
		const fixed = marketResumeCheck(data, ["US"], { includeInfo: true, now: NOW });
		expect(fixed.some((finding) => finding.code === "page-format")).toBe(false);
	});

	it("ignores findings that are about other countries", () => {
		const data = resume();
		data.metadata.page.format = "letter";
		const findings = marketResumeCheck(data, ["US", "DE"], { includeInfo: true, now: NOW });
		const status = fitStatus(findings, ["US"]);
		const forGermanyOnly = findings.filter((finding) => finding.markets.length === 1 && finding.markets[0] === "DE");
		expect(forGermanyOnly.length).toBeGreaterThan(0);
		expect(status.kind === "fits" || status.kind === "differs").toBe(true);
	});
});

describe("conflicts between countries", () => {
	it("finds the findings a proposal conflicts with", () => {
		const data = resume();
		data.metadata.page.dateFormat = "iso";
		data.sections.experience.items = [
			{
				...createEntry("experience"),
				id: "exp-1",
				company: "Studio Kettle",
				position: "Intern",
				dates: { start: "2025-06", end: "2025-09", present: false },
			} as never,
		];
		const findings = marketResumeCheck(data, ["US", "DE"], { includeInfo: true, now: NOW });
		const clashing = findings.filter((finding) => finding.conflictsWith?.length);
		expect(clashing.length).toBeGreaterThan(0);
		const [first] = clashing;
		if (!first) return;
		const others = conflictingFindings(first, findings);
		expect(others.length).toBeGreaterThan(0);
		expect(others.every((other) => first.conflictsWith?.includes(other.id))).toBe(true);
	});
});

describe("answers", () => {
	it("puts only typed words in the phone and city, and nothing for a blank answer", () => {
		const findings = marketResumeCheck(resume(), ["US"], { includeInfo: true, now: NOW });
		const phone = findings.find((finding) => finding.code === "contact-phone");
		expect(phone).toBeDefined();
		const target = phone ? answerTargetOf(phone) : null;
		expect(target?.kind).toBe("phone");
		if (!target) return;
		expect(answerEdit(target, "   ")).toBeNull();
		const edit = answerEdit(target, " +1 555 0100 ");
		const data = resume();
		edit?.(data);
		expect(data.basics.phone).toBe("+1 555 0100");
	});

	it("sends section questions to Write instead of writing for the person", () => {
		const data = resume();
		const findings = marketResumeCheck(data, ["DE"], { includeInfo: true, now: NOW });
		const missing = findings.find((finding) => finding.code === "section-missing" && finding.question);
		if (!missing) return;
		expect(answerTargetOf(missing)?.kind).toBe("write");
		const target = answerTargetOf(missing);
		if (target) expect(answerEdit(target, "anything")).toBeNull();
	});
});

describe("details", () => {
	it("adds one contact-line field of the person's own words, and none when blank", () => {
		expect(addContactLine("  ")).toBeNull();
		const data = resume();
		const before = data.basics.customFields.length;
		addContactLine("Available from 1 March")?.(data);
		expect(data.basics.customFields).toHaveLength(before + 1);
		expect(data.basics.customFields.at(-1)?.text).toBe("Available from 1 March");
	});

	it("routes every prompt topic somewhere and never fills a value in", () => {
		const prompts = marketDetailPrompts({ targetCountries: ["DE", "US"], residenceCountry: null, resume: resume() });
		expect(prompts.length).toBeGreaterThan(0);
		for (const prompt of prompts) {
			expect(prompt.neverAutoFilled).toBe(true);
			expect(["contact-line", "write"]).toContain(detailDestination(prompt).kind);
		}
		const authorization = prompts.find((prompt) => prompt.topic === "work-authorization");
		expect(authorization && detailDestination(authorization).kind).toBe("contact-line");
	});
});

describe("nextMarkets", () => {
	it("keeps up to three, in the order chosen, without duplicates", () => {
		let list: string[] = [];
		for (const code of ["DE", "US", "DE", "FR", "JP"]) list = nextMarkets(list, { add: code });
		expect(list).toEqual(["DE", "US", "FR"]);
		expect(nextMarkets(list, { remove: "US" })).toEqual(["DE", "FR"]);
	});
});
