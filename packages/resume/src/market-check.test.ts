import type { MarketProposal } from "./market-proposal";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { describe, expect, it } from "vite-plus/test";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { MARKET_RESUME_PROFILES } from "@reactive-resume/schema/resume/market-profile";
import { createEntry } from "./entries";
import { marketResumeCheck } from "./market-check";
import { marketDetailPrompts } from "./market-details";
import { applyMarketPreset } from "./market-preset";
import {
	applyMarketProposal,
	applyMarketProposals,
	revertMarketProposal,
	revertMarketProposals,
} from "./market-proposal";
import { findSpelling, respell } from "./market-spelling";
import { inferCareerStage, orderColumn, resumeWordCount } from "./market-utils";

const NOW = new Date("2026-12-04T00:00:00Z");
let counter = 0;
const newId = () => `test-id-${++counter}`;

const item = <T extends Parameters<typeof createEntry>[0]>(type: T, fields: Record<string, unknown>) =>
	({ ...createEntry(type), ...fields }) as never;

/** A synthetic persona: a student whose resume was written for another market. */
function student(): ResumeData {
	const data = structuredClone(defaultResumeData);
	data.picture = { ...data.picture, hidden: false, url: "/photos/synthetic.jpg" };
	data.basics.name = "Mira Quill";
	data.basics.headline = "Computer science student";
	data.basics.email = "mira.quill@example.test";
	data.basics.phone = "";
	data.basics.location = "";
	data.basics.customFields = [
		{ id: "cf-dob", icon: "", text: "Date of birth: 3 March 2003", link: "" },
		{ id: "cf-marital", icon: "", text: "Marital status: single", link: "" },
		{ id: "cf-passport", icon: "", text: "Passport No: X0000000", link: "" },
		{ id: "cf-site", icon: "globe", text: "miraquill.example.test", link: "https://miraquill.example.test" },
	];
	data.summary.content =
		"<p>I organised a coding club and analysed colour contrast for a Labour Party volunteer team.</p>";
	data.sections.education.items = [
		item("education", {
			id: "edu-1",
			school: "Northfield University",
			degree: "BSc",
			area: "Computer Science",
			dates: { start: "2023-09", end: "2027-06", present: false, expected: true },
		}),
	];
	data.sections.experience.items = [
		item("experience", {
			id: "exp-1",
			company: "Studio Kettle",
			position: "Intern",
			dates: { start: "2025-06", end: "2025-09", present: false },
			description: "<ul><li><p>Optimised a build step and prioritised accessibility fixes.</p></li></ul>",
		}),
	];
	data.sections.references.items = [item("references", { id: "ref-1", name: "Available upon request" })];
	data.metadata.page.format = "a4";
	data.metadata.page.dateFormat = "iso";
	data.metadata.page.locale = "en-US";
	data.metadata.layout.pages = [
		{
			fullWidth: false,
			main: ["summary", "experience", "education", "projects", "references", "profiles"],
			sidebar: ["skills", "languages", "interests"],
		},
	];
	return data;
}

const codes = (findings: ReturnType<typeof marketResumeCheck>) => findings.map((finding) => finding.code);
const opts = { now: NOW, newId };

describe("marketResumeCheck: US", () => {
	const resume = student();
	const findings = marketResumeCheck(resume, ["US"], opts);

	it("flags the photo, personal details and identity number, with removal proposals that never hide content silently", () => {
		const photo = findings.find((finding) => finding.code === "photo-shown");
		expect(photo).toMatchObject({ severity: "fix", markets: ["US"], path: "/picture" });
		expect(photo?.proposal?.kind).toBe("patch");
		const details = findings.filter((finding) => finding.code === "personal-detail");
		expect(details.map((finding) => finding.path).toSorted()).toEqual([
			"/basics/customFields/0",
			"/basics/customFields/1",
		]);
		const id = findings.find((finding) => finding.code === "national-id");
		expect(id?.proposal).toMatchObject({ kind: "custom-field-removal", removesContent: true, fieldId: "cf-passport" });
		// The website field is not a personal detail.
		expect(findings.some((finding) => finding.path === "/basics/customFields/3")).toBe(false);
	});

	it("flags paper size, date style, section order, references, and missing contact items as questions", () => {
		expect(codes(findings)).toEqual(
			expect.arrayContaining(["page-format", "date-format", "section-order", "references-listed", "contact-phone"]),
		);
		const phone = findings.find((finding) => finding.code === "contact-phone");
		expect(phone?.question).toBeTruthy();
		expect(phone?.proposal).toBeUndefined();
		expect(findings.find((finding) => finding.code === "page-format")?.proposal).toMatchObject({ kind: "patch" });
	});

	it("proposes US spelling only in running text and leaves capitalized names alone", () => {
		const spelling = findings.filter((finding) => finding.code === "spelling-variant");
		expect(spelling.map((finding) => finding.proposal?.kind)).toEqual(["text", "text"]);
		const summary = spelling.find((finding) => finding.path === "/summary/content")?.proposal;
		if (summary?.kind !== "text") throw new Error("expected a text proposal");
		expect(summary.proposal.after).toBe(
			"<p>I organized a coding club and analyzed color contrast for a Labour Party volunteer team.</p>",
		);
		expect(summary.proposal.source).toBe("check");
	});

	it("never mutates the resume and is deterministic", () => {
		const before = structuredClone(resume);
		const again = marketResumeCheck(resume, ["US"], { now: NOW, newId: () => "same" });
		const twice = marketResumeCheck(resume, ["US"], { now: NOW, newId: () => "same" });
		expect(resume).toEqual(before);
		expect(again).toEqual(twice);
	});

	it("sorts fixes first, then considerations, then info", () => {
		const order = findings.map((finding) => finding.severity);
		expect(order).toEqual(
			order.toSorted((a, b) => ["fix", "consider", "info"].indexOf(a) - ["fix", "consider", "info"].indexOf(b)),
		);
		expect(order[0]).toBe("fix");
	});

	it("keeps the stage-based length rule: a student gets one page", () => {
		const long = structuredClone(resume);
		long.metadata.layout.pages.push({ fullWidth: false, main: [], sidebar: [] });
		const finding = marketResumeCheck(long, ["US"], { ...opts, careerStage: "student" }).find(
			(entry) => entry.code === "too-many-pages",
		);
		expect(finding?.severity).toBe("fix");
		expect(finding?.message).toContain("1 page");
		const experienced = marketResumeCheck(long, ["US"], { ...opts, careerStage: "experienced" });
		expect(codes(experienced)).not.toContain("too-many-pages");
	});

	it("flags a word count over the stage budget as a consideration", () => {
		const wordy = structuredClone(resume);
		wordy.summary.content = `<p>${"steady ".repeat(700)}</p>`;
		const entry = marketResumeCheck(wordy, ["US"], { ...opts, careerStage: "student" }).find(
			(finding) => finding.code === "over-word-budget",
		);
		expect(entry?.severity).toBe("consider");
		expect(resumeWordCount(wordy)).toBeGreaterThan(700);
		expect(codes(marketResumeCheck(wordy, ["US"], { ...opts, careerStage: "student" }))).toContain("summary-long");
	});
});

describe("marketResumeCheck: other markets", () => {
	it("GB: UK spelling and CV wording, no photo, A4 is fine, dates in short format are fine", () => {
		const resume = student();
		resume.metadata.page.dateFormat = "short";
		resume.summary.content = "<p>I organized a club and analyzed color contrast.</p>";
		const findings = marketResumeCheck(resume, ["GB"], opts);
		const spelling = findings.find((finding) => finding.code === "spelling-variant")?.proposal;
		if (spelling?.kind !== "text") throw new Error("expected text");
		expect(spelling.proposal.after).toBe("<p>I organised a club and analysed colour contrast.</p>");
		expect(codes(findings)).not.toContain("page-format");
		expect(codes(findings)).not.toContain("date-format");
		expect(findings.find((finding) => finding.code === "photo-shown")?.message).toContain("CV");
	});

	it("DE: a photo is common and never required; languages are expected early and asked as a question", () => {
		const resume = student();
		resume.picture.hidden = true;
		const findings = marketResumeCheck(resume, ["DE"], opts);
		expect(findings.find((finding) => finding.code === "photo-shown")).toMatchObject({ severity: "info" });
		expect(
			findings.find((finding) => finding.code === "section-missing" && finding.section === "languages"),
		).toMatchObject({
			severity: "info",
		});
		// Date of birth is optional in Germany, so it isn't flagged; gender and identity numbers still are.
		expect(findings.filter((finding) => finding.code === "personal-detail")).toEqual([]);
		expect(codes(findings)).toContain("national-id");
	});

	it("IN: a career objective is the summary name; personal details are not flagged except identity numbers", () => {
		const resume = student();
		const findings = marketResumeCheck(resume, ["IN"], opts);
		expect(findings.filter((finding) => finding.code === "personal-detail")).toEqual([]);
		expect(findings.find((finding) => finding.code === "national-id")).toBeDefined();
		expect(
			findings.find((finding) => finding.code === "section-title" && finding.section === "summary"),
		).toBeUndefined();
	});

	it("FR: asks for the Professional experience wording when the section is titled with a known English variant", () => {
		const resume = student();
		resume.sections.experience.title = "Work history";
		const finding = marketResumeCheck(resume, ["FR"], opts).find((entry) => entry.code === "section-title");
		expect(finding?.proposal).toMatchObject({
			kind: "patch",
			label: 'Rename the section to "Professional experience"',
		});
	});

	it("leaves titles the person wrote themselves alone", () => {
		const resume = student();
		resume.sections.experience.title = "Where I've worked";
		expect(codes(marketResumeCheck(resume, ["FR"], opts))).not.toContain("section-title");
	});

	it("does not touch titles or spelling when the resume isn't in English", () => {
		const resume = student();
		resume.metadata.page.locale = "de-DE";
		resume.sections.experience.title = "Berufserfahrung";
		const findings = marketResumeCheck(resume, ["US"], opts);
		expect(codes(findings)).not.toContain("section-title");
		expect(codes(findings)).not.toContain("spelling-variant");
	});

	it("CA: Letter paper, and either spelling family but not a mix", () => {
		const resume = student();
		resume.summary.content = "<p>I organised a team and analyzed colour choices and prioritized work.</p>";
		const findings = marketResumeCheck(resume, ["CA"], opts);
		expect(findings.find((finding) => finding.code === "page-format")).toBeDefined();
		expect(findings.find((finding) => finding.code === "spelling-mixed")).toBeDefined();
		const plain = student();
		plain.summary.content = "<p>I organised a team and analysed colour choices.</p>";
		expect(codes(marketResumeCheck(plain, ["CA"], opts))).not.toContain("spelling-mixed");
	});

	it("JP: states that the rirekisho form is out of scope", () => {
		const finding = marketResumeCheck(student(), ["JP"], opts).find((entry) => entry.code === "scope-note");
		expect(finding?.severity).toBe("info");
		expect(finding?.message).toContain("rirekisho");
	});

	it("AU: lists referees as normal, so a references section isn't flagged", () => {
		expect(codes(marketResumeCheck(student(), ["AU"], opts))).not.toContain("references-listed");
	});

	it("reports an unknown country as info and checks nothing for it", () => {
		const findings = marketResumeCheck(student(), ["BR"], opts);
		expect(findings.map((finding) => finding.code)).toEqual(["no-profile"]);
	});

	it("checks every profile without throwing and never produces a proposal that removes anything but a contact field", () => {
		for (const profile of MARKET_RESUME_PROFILES) {
			const findings = marketResumeCheck(student(), [profile.country], opts);
			for (const finding of findings)
				if (finding.proposal?.removesContent) expect(finding.proposal.kind).toBe("custom-field-removal");
		}
	});
});

describe("several target countries", () => {
	it("merges identical findings across countries into one with both markets", () => {
		const findings = marketResumeCheck(student(), ["GB", "IE"], opts);
		const photo = findings.filter((finding) => finding.code === "photo-shown");
		expect(photo).toHaveLength(1);
		expect(photo[0]?.markets).toEqual(["GB", "IE"]);
		expect(photo[0]?.message).toContain("United Kingdom and Ireland");
	});

	it("marks contradicting proposals as conflicts, links them, and adds one note about it", () => {
		const findings = marketResumeCheck(student(), ["US", "DE"], opts);
		const dates = findings.filter((finding) => finding.code === "date-format");
		expect(dates.map((finding) => finding.markets[0]).toSorted()).toEqual(["DE", "US"]);
		expect(dates[0]?.conflictsWith).toEqual([dates[1]?.id]);
		expect(dates[1]?.conflictsWith).toEqual([dates[0]?.id]);
		const conflict = findings.find(
			(finding) => finding.code === "conflict" && finding.path === "/metadata/page/dateFormat",
		);
		expect(conflict?.severity).toBe("info");
		expect(conflict?.message).toContain("disagree about the date style");
	});

	it("does not call it a conflict when only one country wants a change", () => {
		const resume = student();
		resume.metadata.page.format = "letter";
		const findings = marketResumeCheck(resume, ["US", "DE"], opts);
		const formats = findings.filter((finding) => finding.code === "page-format");
		expect(formats).toHaveLength(1);
		expect(formats[0]?.markets).toEqual(["DE"]);
		expect(formats[0]?.conflictsWith).toBeUndefined();
	});

	it("explains a real spelling disagreement between the US and the UK", () => {
		const resume = student();
		resume.summary.content = "<p>I organised and analyzed a colour study.</p>";
		const findings = marketResumeCheck(resume, ["US", "GB"], opts);
		const spelling = findings.filter(
			(finding) => finding.code === "spelling-variant" && finding.path === "/summary/content",
		);
		expect(spelling.map((finding) => finding.markets[0]).toSorted()).toEqual(["GB", "US"]);
		expect(spelling[0]?.conflictsWith).toEqual([spelling[1]?.id]);
		expect(findings.some((finding) => finding.code === "conflict" && finding.message.includes("spelling"))).toBe(true);
	});

	it("asks for a city where the contact line should name one", () => {
		const finding = marketResumeCheck(student(), ["DE"], opts).find((entry) => entry.code === "contact-city");
		expect(finding?.question).toContain("city");
		expect(finding?.proposal).toBeUndefined();
	});

	it("uses at most three countries, once each", () => {
		const findings = marketResumeCheck(student(), ["us", "US", "DE", "FR", "JP"], opts);
		const markets = new Set(findings.flatMap((finding) => finding.markets));
		expect(markets.has("JP")).toBe(false);
		expect([...markets].every((code) => ["US", "DE", "FR"].includes(code))).toBe(true);
	});
});

describe("proposals apply and revert", () => {
	it("every proposal applies, changes the resume only as promised, and reverts to the original", () => {
		for (const country of ["US", "GB", "DE", "FR", "CA", "IN", "JP", "AU"]) {
			const resume = student();
			resume.summary.content = "<p>I organised and analyzed a colour study.</p>";
			for (const finding of marketResumeCheck(resume, [country], opts)) {
				const proposal = finding.proposal;
				if (!proposal) continue;
				const applied = applyMarketProposal(resume, proposal);
				expect(applied.ok, `${country} ${finding.code}`).toBe(true);
				if (!applied.ok) continue;
				expect(applied.resume).not.toEqual(resume);
				const reverted = revertMarketProposal(applied.resume, proposal);
				expect(reverted.ok, `${country} ${finding.code} revert`).toBe(true);
				if (reverted.ok) expect(reverted.resume).toEqual(resume);
			}
		}
	});

	it("applying a proposal never mutates its input", () => {
		const resume = student();
		const before = structuredClone(resume);
		const proposals = marketResumeCheck(resume, ["US"], opts).flatMap((finding) =>
			finding.proposal ? [finding.proposal] : [],
		);
		applyMarketProposals(resume, proposals);
		expect(resume).toEqual(before);
	});

	it("accepting several removals in any order keeps each field's place on revert", () => {
		const resume = student();
		const removals = marketResumeCheck(resume, ["US"], opts)
			.map((finding) => finding.proposal)
			.filter(
				(proposal): proposal is Extract<MarketProposal, { kind: "custom-field-removal" }> =>
					proposal?.kind === "custom-field-removal",
			);
		expect(removals).toHaveLength(3);
		const batch = applyMarketProposals(resume, [...removals].reverse());
		expect(batch.stale).toEqual([]);
		expect(batch.resume.basics.customFields.map((field) => field.id)).toEqual(["cf-site"]);
		const back = revertMarketProposals(batch.resume, [...removals].reverse());
		expect(back.stale).toEqual([]);
		expect(back.resume.basics.customFields.map((field) => field.id).toSorted()).toEqual(
			resume.basics.customFields.map((field) => field.id).toSorted(),
		);
	});

	it("rejects a proposal whose target changed, without throwing", () => {
		const resume = student();
		const photo = marketResumeCheck(resume, ["US"], opts).find((finding) => finding.code === "photo-shown")?.proposal;
		if (!photo) throw new Error("expected a proposal");
		const changed = structuredClone(resume);
		changed.picture.hidden = true;
		expect(applyMarketProposal(changed, photo)).toMatchObject({ ok: false });
		const edited = structuredClone(resume);
		edited.summary.content = "<p>Something new.</p>";
		const spelling = marketResumeCheck(resume, ["US"], opts).find(
			(finding) => finding.code === "spelling-variant" && finding.path === "/summary/content",
		)?.proposal;
		if (!spelling) throw new Error("expected a proposal");
		expect(applyMarketProposal(edited, spelling)).toMatchObject({ ok: false });
	});

	it("adds an empty draft entry for a missing expected section, and reverts it", () => {
		const resume = student();
		const finding = marketResumeCheck(resume, ["DE"], opts).find(
			(entry) => entry.code === "section-missing" && entry.section === "languages",
		);
		expect(finding?.question).toContain("languages");
		const proposal = finding?.proposal;
		if (!proposal) throw new Error("expected a proposal");
		const applied = applyMarketProposal(resume, proposal);
		if (!applied.ok) throw new Error(applied.reason);
		expect(applied.resume.sections.languages.items).toHaveLength(1);
		expect(applied.resume.sections.languages.items[0]).toMatchObject({ language: "", fluency: "" });
		const reverted = revertMarketProposal(applied.resume, proposal);
		if (!reverted.ok) throw new Error(reverted.reason);
		expect(reverted.resume).toEqual(resume);
	});

	it("shows a hidden section again rather than asking for new content", () => {
		const resume = student();
		resume.sections.skills.items = [item("skills", { id: "s1", name: "TypeScript" })];
		resume.sections.skills.hidden = true;
		const finding = marketResumeCheck(resume, ["US"], { ...opts, careerStage: "student" }).find(
			(entry) => entry.code === "section-hidden",
		);
		expect(finding?.proposal).toMatchObject({ kind: "patch", label: "Show the section" });
	});
});

describe("applyMarketPreset", () => {
	it("proposes paper, dates, photo, references and order for the US and reports what already matches", () => {
		const resume = student();
		const preset = applyMarketPreset(resume, "US", { now: NOW });
		const labels = preset.proposals.map((proposal) => proposal.label);
		expect(labels).toEqual([
			"Use US Letter paper",
			"Print dates like Mar 2022",
			"Hide the photo",
			"Hide the section",
			"Put the sections in the usual order",
		]);
		expect(preset.stage).toBe("student");
		expect(preset.alreadyMatching.length).toBeGreaterThan(0);
	});

	it("proposes Europass headings and order for an EU country, and only there", () => {
		const resume = student();
		resume.summary.title = "Profile";
		resume.summary.content = "<p>Student looking for an internship.</p>";
		resume.summary.hidden = false;
		const europass = applyMarketPreset(resume, "NL", { now: NOW, europass: true });
		const titles = europass.proposals.filter((proposal) => proposal.label.startsWith("Rename"));
		expect(JSON.stringify(titles)).toMatch(/About me/);
		expect(europass.notes.join(" ")).toMatch(/europass\.europa\.eu/);
		const plain = applyMarketPreset(resume, "NL", { now: NOW });
		expect(JSON.stringify(plain.proposals)).not.toMatch(/About me/);
		// The UK is not a Europass country: the option changes nothing there.
		const uk = applyMarketPreset(resume, "GB", { now: NOW, europass: true });
		expect(uk.notes.join(" ")).not.toMatch(/Europass/);
		const batch = applyMarketProposals(resume, europass.proposals);
		expect(batch.stale).toEqual([]);
		expect(batch.resume.summary.content).toBe(resume.summary.content);
	});

	it("never deletes content: applying everything keeps every entry, field and the photo file", () => {
		const resume = student();
		const preset = applyMarketPreset(resume, "US", { now: NOW });
		const batch = applyMarketProposals(resume, preset.proposals);
		expect(batch.stale).toEqual([]);
		expect(preset.proposals.every((proposal) => !proposal.removesContent)).toBe(true);
		const after = batch.resume;
		expect(after.picture.url).toBe(resume.picture.url);
		expect(after.picture.hidden).toBe(true);
		expect(after.sections.references.hidden).toBe(true);
		expect(after.sections.references.items).toEqual(resume.sections.references.items);
		expect(after.basics).toEqual(resume.basics);
		expect(after.summary.content).toBe(resume.summary.content);
		const ids = (data: ResumeData) =>
			Object.values(data.sections)
				.flatMap((section) => section.items.map((entry) => entry.id))
				.toSorted();
		expect(ids(after)).toEqual(ids(resume));
		const placed = (data: ResumeData) =>
			data.metadata.layout.pages.flatMap((page) => [...page.main, ...page.sidebar]).toSorted();
		expect(placed(after)).toEqual(placed(resume));
	});

	it("is reversible, in any batch order", () => {
		for (const country of ["US", "DE", "GB", "FR", "IN"]) {
			const resume = student();
			const preset = applyMarketPreset(resume, country, { now: NOW });
			const batch = applyMarketProposals(resume, preset.proposals);
			const back = revertMarketProposals(batch.resume, batch.applied);
			expect(back.stale).toEqual([]);
			expect(back.resume).toEqual(resume);
		}
	});

	it("puts education first for a student and experience first otherwise, within each column", () => {
		const resume = student();
		const preset = applyMarketPreset(resume, "US", { now: NOW });
		const batch = applyMarketProposals(resume, preset.proposals);
		const main = batch.resume.metadata.layout.pages[0]?.main ?? [];
		expect(main.indexOf("education")).toBeLessThan(main.indexOf("experience"));
		const worker = structuredClone(resume);
		worker.sections.education.items = [
			item("education", {
				id: "e2",
				school: "Northfield",
				dates: { start: "2010-09", end: "2014-06", present: false },
			}),
		];
		const experienced = applyMarketPreset(worker, "US", { now: NOW, careerStage: "experienced" });
		const next = applyMarketProposals(worker, experienced.proposals).resume.metadata.layout.pages[0]?.main ?? [];
		expect(next.indexOf("experience")).toBeLessThan(next.indexOf("education"));
	});

	it("keeps custom sections in their slots when reordering", () => {
		expect(
			orderColumn(["experience", "uuid-1", "education", "summary"], ["summary", "education", "experience"]),
		).toEqual(["summary", "uuid-1", "education", "experience"]);
	});

	it("proposes nothing for a resume that already matches, and for an unknown country", () => {
		const resume = student();
		resume.picture.hidden = true;
		resume.sections.references.items = [];
		resume.metadata.page.format = "a4";
		resume.metadata.page.dateFormat = "short";
		resume.metadata.layout.pages[0] = {
			fullWidth: false,
			main: ["summary", "education", "experience", "projects", "profiles"],
			sidebar: ["skills", "languages", "interests"],
		};
		expect(applyMarketPreset(resume, "GB", { now: NOW }).proposals.map((proposal) => proposal.label)).toEqual([]);
		expect(applyMarketPreset(resume, "BR").proposals).toEqual([]);
	});

	it("does not rename sections of a non-English resume", () => {
		const resume = student();
		resume.metadata.page.locale = "fr-FR";
		const preset = applyMarketPreset(resume, "FR", { now: NOW });
		expect(preset.proposals.every((proposal) => !proposal.label.startsWith("Rename"))).toBe(true);
		expect(preset.notes.join(" ")).toContain("English");
	});

	it("is deterministic", () => {
		expect(applyMarketPreset(student(), "DE", { now: NOW })).toEqual(applyMarketPreset(student(), "DE", { now: NOW }));
	});
});

describe("marketDetailPrompts", () => {
	it("asks about relocation only when the target isn't the residence, and words it to hold either way when unset", () => {
		const same = marketDetailPrompts({ targetCountries: ["DE"], residenceCountry: "DE" });
		expect(same.some((prompt) => prompt.topic === "relocation")).toBe(false);
		const away = marketDetailPrompts({ targetCountries: ["DE"], residenceCountry: "IN" });
		expect(away.find((prompt) => prompt.topic === "relocation")?.reason).toBe("target-differs-from-residence");
		const unknown = marketDetailPrompts({ targetCountries: ["DE"] });
		expect(unknown.find((prompt) => prompt.topic === "relocation")).toMatchObject({ reason: "residence-unknown" });
		expect(unknown.find((prompt) => prompt.topic === "relocation")?.question).toContain("If you don't already live in");
	});

	it("never fills, infers or insists: every prompt is optional, has no value, and says to write only what is true", () => {
		const prompts = marketDetailPrompts({ targetCountries: ["CH", "AE", "US"], residenceCountry: "IN" });
		expect(prompts.length).toBeGreaterThan(8);
		for (const prompt of prompts) {
			expect(prompt.neverAutoFilled).toBe(true);
			expect(prompt.safeToLeaveBlank).toBe(true);
			expect(Object.keys(prompt)).not.toContain("value");
			expect(prompt.template ?? "").not.toMatch(/citizen|national of/i);
		}
		for (const prompt of prompts.filter((entry) => entry.topic === "work-authorization")) {
			expect(prompt.guidance).toContain("true");
			expect(prompt.guidance).toContain("never guessed from your nationality");
		}
	});

	it("asks differently where a permit line is common, and is quiet where it is rare", () => {
		const ch = marketDetailPrompts({ targetCountries: ["CH"] }).find((prompt) => prompt.topic === "work-authorization");
		const inn = marketDetailPrompts({ targetCountries: ["IN"] }).find(
			(prompt) => prompt.topic === "work-authorization",
		);
		expect(ch?.level).toBe("common");
		expect(ch?.question).toContain("is common");
		expect(inn?.level).toBe("uncommon");
		expect(inn?.question).toContain("rarely");
	});

	it("marks what the resume already says, and surfaces country extras as optional questions", () => {
		const resume = student();
		resume.summary.content = "<p>Open to relocating. Notice period: one month.</p>";
		const prompts = marketDetailPrompts({ targetCountries: ["IN"], residenceCountry: "DE", resume });
		expect(prompts.find((prompt) => prompt.topic === "relocation")?.alreadyOnResume).toBe(true);
		expect(prompts.find((prompt) => prompt.topic === "availability")?.alreadyOnResume).toBe(true);
		expect(prompts.map((prompt) => prompt.id)).toContain("IN:extra:declaration");
		expect(prompts.find((prompt) => prompt.topic === "phone-country-code")).toBeDefined();
	});

	it("is deterministic and ignores unknown countries", () => {
		expect(marketDetailPrompts({ targetCountries: ["BR"] })).toEqual([]);
		expect(marketDetailPrompts({ targetCountries: ["FR", "NL"] })).toEqual(
			marketDetailPrompts({ targetCountries: ["FR", "NL"] }),
		);
	});
});

describe("spelling", () => {
	it("changes listed words only in running text and keeps case, names, links and tags", () => {
		const html =
			'<p>Colour matters. We organised. Join <a href="https://colour.example.test/organise">colour tool</a>. the Labour Party; Color Labs.</p>';
		expect(respell(html, "uk")).toBe(
			'<p>Color matters. We organized. Join <a href="https://colour.example.test/organise">color tool</a>. the Labour Party; Color Labs.</p>',
		);
		expect(findSpelling("<p>ORGANISE the programme</p>", "uk")).toEqual([
			{ from: "ORGANISE", to: "ORGANIZE" },
			{ from: "programme", to: "program" },
		]);
	});

	it("does not turn the computing word 'program' into 'programme'", () => {
		expect(findSpelling("<p>Wrote a program.</p>", "us")).toEqual([]);
	});

	it("leaves words that are the same in both variants alone", () => {
		expect(respell("<p>Supervised exercise advice and the enterprise licence.</p>", "uk")).toBe(
			"<p>Supervised exercise advice and the enterprise licence.</p>",
		);
	});
});

describe("career stage", () => {
	it("infers student, early and experienced cautiously", () => {
		const resume = student();
		expect(inferCareerStage(resume, NOW)).toBe("student");
		resume.sections.education.items = [];
		expect(inferCareerStage(resume, NOW)).toBe("early");
		resume.sections.experience.items = [
			item("experience", { id: "x", company: "Studio Kettle", dates: { start: "2016-01", end: null, present: true } }),
		];
		expect(inferCareerStage(resume, NOW)).toBe("experienced");
	});
});
