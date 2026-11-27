import type { Locale } from "@reactive-resume/utils/locale";
import { describe, expect, it } from "vite-plus/test";
import { getPdfFallbackFontFamilies } from "@reactive-resume/fonts";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { isRTL } from "@reactive-resume/utils/locale";
import catalog from "../section-title-catalog.json";
import { resumeContentScripts } from "./use-register-fonts";

/**
 * Every language lol prints section titles in has a fallback font assigned for each non-Latin script its titles use.
 * This checks the assignment, not each glyph in each font file, and says nothing about translation quality.
 */
describe("script coverage across resume languages", () => {
	const locales = Object.entries(catalog as Record<string, Record<string, string>>);

	it("covers more than 30 languages, including right-to-left ones", () => {
		const languages = new Set(locales.map(([locale]) => locale.split("-")[0]));
		expect(languages.size).toBeGreaterThanOrEqual(30);
		expect(locales.filter(([locale]) => isRTL(locale)).length).toBeGreaterThanOrEqual(3);
	});

	it("assigns a fallback font to every script the titles use", () => {
		const uncovered: string[] = [];
		const seen = new Set<string>();
		for (const [locale, titles] of locales) {
			const data = structuredClone(defaultResumeData);
			data.summary.content = Object.values(titles).join(" ");
			for (const script of resumeContentScripts(data)) {
				seen.add(script);
				const fonts = getPdfFallbackFontFamilies("IBM Plex Serif", {
					locale: locale as Locale,
					scripts: [script],
				});
				if (fonts.length === 0) uncovered.push(`${locale}:${script}`);
			}
		}
		expect(uncovered).toEqual([]);
		// Arabic, Hebrew, the Indic scripts, CJK and others are really present, so this isn't passing on Latin alone.
		expect(seen.size).toBeGreaterThanOrEqual(15);
	});
});
