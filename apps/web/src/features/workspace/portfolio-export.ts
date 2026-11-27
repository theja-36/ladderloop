import type { PortfolioData } from "@reactive-resume/schema/workspace";

const escapeHtml = (value: string) =>
	value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;");

export const safeLink = (value: string) => (/^https?:\/\//i.test(value) ? value : null);

/** Sections and items that have something to show, in order. The preview and the file show the same. */
export const shownSections = (data: PortfolioData) =>
	data.sections
		.filter((section) => section.visible)
		.map((section) => ({
			...section,
			items: section.items.filter((item) => item.title.trim() || item.text.trim() || item.link),
		}))
		.filter((section) => section.items.length > 0);

const paragraphs = (value: string) =>
	value
		.split(/\n{2,}/)
		.filter((part) => part.trim())
		.map((part) => `<p>${escapeHtml(part.trim()).replaceAll("\n", "<br>")}</p>`)
		.join("");

/** Email addresses and phone numbers someone may not want in a file that gets passed around. */
export function contactDetails(data: PortfolioData): string[] {
	const text = [
		data.title,
		data.headline,
		data.about,
		...shownSections(data).flatMap((section) => section.items.flatMap((item) => [item.title, item.text, item.link])),
	].join("\n");
	const found = [
		...(text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? []),
		...(text.match(/(?<!\d)\+?\d[\d ()-]{8,}\d(?!\d)/g) ?? []).filter(
			(value) => value.replaceAll(/\D/g, "").length >= 10,
		),
	];
	return [...new Set(found)];
}

const STYLES = {
	plain: "h1,h2{font-family:system-ui,sans-serif}h1{font-size:2rem;letter-spacing:-.02em}",
	editorial: "h1,h2{font-family:Georgia,'Times New Roman',serif;font-weight:400}h1{font-size:2.75rem;line-height:1.1}",
};

/**
 * One self-contained page: no scripts, no outside requests (the policy forbids them), every word escaped. It is a
 * file for the person to keep or host themselves; lol publishes nothing.
 */
export function portfolioHtml(data: PortfolioData, language = "en") {
	const sections = shownSections(data)
		.map(
			(section) =>
				`<section><h2>${escapeHtml(section.title)}</h2>${section.items
					.map((item) => {
						const link = safeLink(item.link);
						return `<article>${item.title ? `<h3>${escapeHtml(item.title)}</h3>` : ""}${paragraphs(item.text)}${
							link ? `<p><a href="${escapeHtml(link)}" rel="noopener noreferrer">${escapeHtml(link)}</a></p>` : ""
						}</article>`;
					})
					.join("")}</section>`,
		)
		.join("");
	return `<!doctype html>
<html lang="${escapeHtml(language)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<meta name="robots" content="noindex">
<title>${escapeHtml(data.title)}</title>
<style>
body{max-width:44rem;margin:0 auto;padding:3rem 1.25rem;font:1rem/1.65 system-ui,sans-serif;color:#171c19;background:#fff;overflow-wrap:anywhere}
h2{margin-top:2.5rem;padding-top:1.25rem;border-top:1px solid #d9ded9;font-size:1.25rem}
h3{margin-bottom:0;font-size:1rem}article p{margin:.35rem 0}a{color:#1d6347}
${STYLES[data.template]}
@media print{body{padding:0;max-width:none}article{break-inside:avoid}}
</style>
</head>
<body>
<main>
<header><h1>${escapeHtml(data.title)}</h1>${data.headline ? `<p><strong>${escapeHtml(data.headline)}</strong></p>` : ""}${paragraphs(data.about)}</header>
${sections}
</main>
</body>
</html>
`;
}
