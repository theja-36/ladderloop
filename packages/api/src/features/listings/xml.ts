/**
 * A small XML reader for job feeds published as XML (Personio's `/xml` feed), with no third-party package. It builds a
 * tree of elements with their text; attributes are kept as plain strings. It refuses any document type declaration, so
 * no external entity or entity expansion can happen, and it never runs or fetches anything a document names.
 */
export type XmlElement = { name: string; attributes: Record<string, string>; children: XmlElement[]; text: string };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (text: string) =>
	text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
		if (name[0] === "#") {
			const code = name[1]?.toLowerCase() === "x" ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
			return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : whole;
		}
		return ENTITIES[name.toLowerCase()] ?? whole;
	});

export class XmlError extends Error {}

const MAX_DEPTH = 64;

/** The document's root element. Throws XmlError for a document type declaration or broken nesting. */
export function parseXml(source: string): XmlElement {
	if (/<!DOCTYPE|<!ENTITY/i.test(source)) throw new XmlError("Document type declarations are not accepted.");
	const root: XmlElement = { name: "#document", attributes: {}, children: [], text: "" };
	const stack: XmlElement[] = [root];
	const token =
		/<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
	let match: RegExpExecArray | null;
	let consumed = 0;
	while ((match = token.exec(source))) {
		if (match.index !== consumed) throw new XmlError("The document is not well formed.");
		consumed = token.lastIndex;
		const current = stack.at(-1) as XmlElement;
		const [, cdata, closing, opening, attributeText, selfClosing, text] = match;
		if (cdata !== undefined) current.text += cdata;
		else if (text !== undefined) current.text += decode(text);
		else if (closing !== undefined) {
			if (stack.length < 2 || current.name !== closing) throw new XmlError("The document is not well formed.");
			stack.pop();
		} else if (opening !== undefined) {
			const attributes: Record<string, string> = {};
			for (const pair of (attributeText ?? "").matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))
				attributes[pair[1] ?? ""] = decode(pair[2] ?? pair[3] ?? "");
			const element: XmlElement = { name: opening, attributes, children: [], text: "" };
			current.children.push(element);
			if (!selfClosing) {
				if (stack.length > MAX_DEPTH) throw new XmlError("The document is nested too deeply.");
				stack.push(element);
			}
		}
	}
	if (consumed !== source.length || stack.length !== 1) throw new XmlError("The document is not well formed.");
	const element = root.children[0];
	if (!element || root.children.length !== 1) throw new XmlError("The document has no single root element.");
	return element;
}

/** The first child element with this name. */
export const child = (element: XmlElement | null | undefined, name: string) =>
	element?.children.find((entry) => entry.name === name) ?? null;
/** Every child element with this name. */
export const childrenNamed = (element: XmlElement | null | undefined, name: string) =>
	element?.children.filter((entry) => entry.name === name) ?? [];
/** A child element's trimmed text, or null when it is missing or empty. */
export const childText = (element: XmlElement | null | undefined, name: string, max = 2000) => {
	const text = child(element, name)?.text.trim();
	return text ? text.slice(0, max) : null;
};
/** Whether a parsed body is an XML element tree (adapters receive `unknown`). */
export const isXmlElement = (value: unknown): value is XmlElement =>
	typeof value === "object" &&
	value !== null &&
	typeof (value as XmlElement).name === "string" &&
	Array.isArray((value as XmlElement).children);
