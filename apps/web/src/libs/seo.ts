import { t } from "@lingui/core/macro";
import { APP_NAME } from "@reactive-resume/utils/brand";

/**
 * The server writes every page's canonical link, hreflang alternates, social cards and site-wide structured data into
 * the HTML it sends (apps/server/src/static/web.ts), so crawlers that never run JavaScript see them. Routes only set
 * what changes as the visitor navigates: the title, the description and, where needed, `noindex`.
 */

const appName = APP_NAME;

export const createNoindexFollowMeta = () => ({ name: "robots", content: "noindex, follow" });

const jsonLdEscapes: Record<string, string> = {
	"<": "\\u003C",
	">": "\\u003E",
	"&": "\\u0026",
	"\u2028": "\\u2028",
	"\u2029": "\\u2029",
};

/** JSON for an inline `application/ld+json` script, escaped so no string in it can close the script early. */
export const serializeJsonLd = (data: Record<string, unknown>) =>
	JSON.stringify(data).replace(/[<>&\u2028\u2029]/g, (character) => jsonLdEscapes[character] ?? character);

/** The homepage's title and description in the active locale. The prerendered page and the route share them. */
export const getHomepageMeta = () => ({
	title: `${t`Resume builder with PDF & Word downloads`} | ${appName}`,
	description: t`Create, tailor and share your resume, with PDF and Word downloads, and track your job applications.`,
});

/** lol's own front page: says what the product does, nothing about pricing or outcomes (D-016, D-025). */
export const getLolHomeMeta = () => ({
	title: `${t`Your job search, in one place you control`} | ${appName}`,
	description: t`Keep a profile, write resumes and cover letters, save jobs and internships, and follow each application. Suggestions are proposals you accept or reject.`,
});

/** The ATS checker's title and description in the active locale. The prerendered page and the route share them. */
export const getAtsCheckerMeta = () => ({
	title: `${t`ATS resume checker`} | ${appName}`,
	// Keep under ~120 characters so Google's mobile SERP snippet is not truncated at 3 lines.
	description: t`Check whether software can read your resume PDF. Runs entirely in your browser, so your file is never uploaded.`,
});

export const getTemplatesMeta = () => ({
	title: `${t`Resume templates with PDF examples`} | ${appName}`,
	description: t`Browse resume templates, compare one-column and two-column layouts, and download sample PDFs. Customize your resume and export to PDF or Word.`,
});

/** Shared app and saved-document tab title. Marketing pages keep their own search titles. */
export const getPageTitle = (label: string) => `${label} | ${appName}`;
