import type { FixtureOptions } from "./test-fixtures";
import { describe, expect, it } from "vite-plus/test";
import { analyzePdfResume } from "./index";
import { ATS_RUBRICS } from "./rubric";
import { healthyResume, makeRawExtraction, scannedResume, twoColumnResume } from "./test-fixtures";

/**
 * A labelled validation set for rubric `lol-pdf-parse` v1. Each case is a synthetic file whose problem is known because
 * we built it, with what the rubric must (and must not) say. A change to the rubric that flips one of these is a
 * deliberate rubric change: bump the version and update the case, never loosen the case silently.
 *
 * These fixtures validate the rubric against files we constructed. They do not show how any employer's system behaves.
 */
const NOW = new Date("2024-06-15T00:00:00Z");

type Case = {
	name: string;
	build: () => ReturnType<typeof makeRawExtraction>;
	mustFind?: string[];
	mustNotFind?: string[];
	/** Inclusive bounds for the 0-100 indicator. */
	score?: [number, number];
	capped?: boolean;
};

const withHealthy = (overrides: FixtureOptions) => () => healthyResume(overrides);

const CASES: Case[] = [
	{
		name: "1 clean single-column resume",
		build: () => healthyResume(),
		mustNotFind: ["NO_TEXT_LAYER"],
		score: [100, 100],
	},
	{
		name: "2 scanned image with no text layer",
		build: () => scannedResume(),
		mustFind: ["NO_TEXT_LAYER"],
		score: [0, 10],
		capped: true,
	},
	{
		name: "3 encrypted file",
		build: withHealthy({ metadata: { isEncrypted: true } }),
		mustFind: ["ENCRYPTED_PDF"],
		capped: true,
	},
	{
		name: "4 interactive form file (XFA)",
		build: withHealthy({ metadata: { isXfa: true } }),
		mustFind: ["XFA_FORM"],
		capped: true,
	},
	{
		name: "5 PDF portfolio cover",
		build: withHealthy({ metadata: { isCollection: true } }),
		mustFind: ["PDF_PORTFOLIO"],
		// A warning, not a blocker: the rubric flags it without capping the indicator.
		capped: false,
	},
	{
		name: "6 invisible text layer",
		build: withHealthy({ pages: { 1: { operators: { invisibleTextItems: 40 } } } }),
		mustFind: ["INVISIBLE_TEXT"],
		// Known limitation: a warning costs only its own category, so hidden text lowers the indicator by about five
		// points. The finding, not the number, is the signal.
		score: [0, 95],
	},
	{
		name: "7 white-filled hidden text",
		build: withHealthy({ pages: { 1: { operators: { whiteFillTextItems: 40 } } } }),
		mustFind: ["WHITE_TEXT"],
		score: [0, 95],
	},
	{
		name: "8 mostly image page",
		build: withHealthy({ pages: { 1: { operators: { imageAreaRatio: 0.9, imageCount: 2 } } } }),
		mustFind: ["HIGH_IMAGE_COVERAGE"],
	},
	{
		name: "9 two columns stored left-then-right",
		build: () => twoColumnResume(),
		mustFind: ["MULTI_COLUMN_LAYOUT"],
	},
	{
		name: "10 oversized file",
		build: withHealthy({ file: { sizeBytes: 12_000_000 } }),
		mustFind: ["FILE_TOO_LARGE"],
	},
	{
		name: "11 large but acceptable file is a tip, not a finding",
		build: withHealthy({ file: { sizeBytes: 1_500_000 } }),
		mustNotFind: ["FILE_TOO_LARGE"],
		score: [100, 100],
	},
	{
		name: "12 contact details in the page margin",
		build: () =>
			makeRawExtraction({
				lines: ["Ada Lovelace analytical engineer at the engines", { text: "ada@example.com", y: 4 }],
			}),
		mustFind: ["TEXT_IN_MARGIN_ZONE"],
	},
	{
		name: "13 no email anywhere",
		build: () =>
			makeRawExtraction({
				lines: [
					{ text: "Ada Lovelace", size: 20 },
					"Principal Engineer, London",
					"EXPERIENCE",
					"Analytical Engines | London",
				],
			}),
		mustFind: ["NO_EMAIL"],
	},
	{
		name: "14 letter-spaced text exported one character at a time",
		build: () =>
			makeRawExtraction({
				lines: [
					"Experienced engineer delivering reliable analytical tooling",
					"Built the first programme for the analytical engine",
					"Led a team of six engineers through a long migration",
					"Wrote clear documentation for every released component",
					"Mentored junior colleagues and reviewed their designs",
				].map((text) => ({ text, perCharacter: true })),
			}),
		mustFind: ["SPLIT_CHARACTER_SPACING"],
	},
];

describe("lol-pdf-parse v1 validation set", () => {
	for (const entry of CASES) {
		it(entry.name, () => {
			const report = analyzePdfResume(entry.build(), { now: NOW });
			const found = [...report.findings, ...report.tips].map((finding) => finding.code as string);
			for (const code of entry.mustFind ?? []) expect(found, `expected ${code}`).toContain(code);
			for (const code of entry.mustNotFind ?? []) expect(found, `did not expect ${code}`).not.toContain(code);
			if (entry.score) {
				expect(report.score).toBeGreaterThanOrEqual(entry.score[0]);
				expect(report.score).toBeLessThanOrEqual(entry.score[1]);
			}
			if (entry.capped !== undefined) expect(report.cappedBy.length > 0).toBe(entry.capped);
		});
	}

	it("has at least twelve labelled cases and covers both outcomes", () => {
		expect(CASES.length).toBeGreaterThanOrEqual(12);
		expect(CASES.some((entry) => entry.capped)).toBe(true);
		expect(CASES.some((entry) => entry.score?.[0] === 100)).toBe(true);
	});

	it("keeps job-description alignment out of the parsing indicator and labels both rubrics", () => {
		const base = analyzePdfResume(healthyResume(), { now: NOW });
		const withJd = analyzePdfResume(healthyResume(), {
			now: NOW,
			jobDescription: "Requirements\n- Kubernetes and Terraform experience\n- Fluent in Rust",
		});
		expect(withJd.score).toBe(base.score);
		expect(withJd.jd?.missingTerms.length).toBeGreaterThan(0);
		expect(ATS_RUBRICS.parsing.id).not.toBe(ATS_RUBRICS.alignment.id);
		expect(ATS_RUBRICS.parsing.doesNotMeasure.join(" ")).toMatch(/employer/i);
	});
});
