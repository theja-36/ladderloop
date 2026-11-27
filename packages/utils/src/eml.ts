/**
 * Reads a saved or forwarded email file (.eml) far enough to turn it into the same text a person would paste: sender,
 * subject and words. The web app runs this in the browser, so the file itself is never uploaded. Attachments are never
 * opened. The input is the file's bytes, one character per byte, so each part can be decoded with its own charset.
 */
export const MAX_EML_BYTES = 1_000_000;
const MAX_DEPTH = 5;
const MAX_PARTS = 40;

export type EmlMessage = { from: string; subject: string; body: string };

type Part = { headers: Map<string, string>; content: string };

function split(raw: string): Part {
	const text = raw.replaceAll("\r\n", "\n");
	const end = text.indexOf("\n\n");
	const head = end === -1 ? text : text.slice(0, end);
	const headers = new Map<string, string>();
	// A line starting with a space or tab continues the header above it.
	for (const line of head.replaceAll(/\n[ \t]+/g, " ").split("\n")) {
		const match = /^([!-9;-~]+):[ \t]*(.*)$/.exec(line);
		const name = match?.[1]?.toLowerCase();
		if (name && !headers.has(name)) headers.set(name, match?.[2] ?? "");
	}
	return { headers, content: end === -1 ? "" : text.slice(end + 2) };
}

const bytesOf = (binary: string) => Uint8Array.from(binary, (char) => char.charCodeAt(0) & 0xff);

function decodeCharset(binary: string, charset: string) {
	try {
		return new TextDecoder(charset || "utf-8").decode(bytesOf(binary));
	} catch {
		return new TextDecoder("utf-8").decode(bytesOf(binary));
	}
}

const fromQuotedPrintable = (value: string) =>
	value
		.replaceAll(/=\n/g, "")
		.replaceAll(/=([0-9A-Fa-f]{2})/g, (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)));

function fromBase64(value: string) {
	try {
		return atob(value.replaceAll(/[^A-Za-z0-9+/=]/g, ""));
	} catch {
		return "";
	}
}

/** RFC 2047 encoded words in a header: =?utf-8?B?...?= and =?utf-8?Q?...?= */
function decodeHeader(value: string) {
	return decodeCharset(value, "utf-8")
		.replaceAll(/(\?=)\s+(?==\?)/g, "$1")
		.replaceAll(/=\?([^?]+)\?([bqBQ])\?([^?]*)\?=/g, (_, charset: string, kind: string, data: string) =>
			decodeCharset(
				kind.toLowerCase() === "b" ? fromBase64(data) : fromQuotedPrintable(data.replaceAll("_", " ")),
				charset,
			),
		);
}

const parameter = (header: string, name: string) =>
	new RegExp(`;\\s*${name}\\s*=\\s*(?:"([^"]*)"|([^;\\s]+))`, "i").exec(header)?.slice(1).find(Boolean) ?? "";

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

const htmlToText = (html: string) =>
	html
		.replaceAll(/<(style|script|head)\b[\s\S]*?<\/\1\s*>/gi, " ")
		.replaceAll(/<(?:br|\/p|\/div|\/tr|\/li|\/h[1-6])\b[^>]*>/gi, "\n")
		.replaceAll(/<[^>]*>/g, " ")
		.replaceAll(/&(#?\w+);/g, (all, name: string) =>
			name.startsWith("#") ? String.fromCodePoint(Number(name.slice(1)) || 32) : (ENTITIES[name] ?? all),
		)
		.replaceAll(/[ \t]+/g, " ")
		.replaceAll(/\n\s*\n+/g, "\n\n")
		.trim();

type Texts = { plain: string[]; html: string[]; seen: number };

function collect(part: Part, into: Texts, depth: number) {
	if (depth > MAX_DEPTH || into.seen++ > MAX_PARTS) return;
	const type = part.headers.get("content-type") ?? "text/plain";
	if (/^attachment/i.test(part.headers.get("content-disposition") ?? "")) return;
	if (/^multipart\//i.test(type)) {
		const boundary = parameter(type, "boundary");
		if (!boundary) return;
		// The first piece is the preamble; the piece after the closing marker starts with "--".
		for (const piece of part.content.split(`--${boundary}`).slice(1)) {
			if (piece.startsWith("--")) break;
			collect(split(piece.replace(/^[^\n]*\n/, "")), into, depth + 1);
		}
		return;
	}
	if (/^message\/rfc822/i.test(type)) {
		collect(split(part.content), into, depth + 1);
		return;
	}
	if (!/^text\/(?:plain|html)/i.test(type)) return;
	const encoding = (part.headers.get("content-transfer-encoding") ?? "").trim().toLowerCase();
	const binary =
		encoding === "base64"
			? fromBase64(part.content)
			: encoding === "quoted-printable"
				? fromQuotedPrintable(part.content)
				: part.content;
	const text = decodeCharset(binary, parameter(type, "charset")).replaceAll("\r\n", "\n");
	if (/^text\/html/i.test(type)) into.html.push(htmlToText(text));
	else into.plain.push(text.trim());
}

export function parseEml(raw: string): EmlMessage {
	const message = split(raw.slice(0, MAX_EML_BYTES));
	const texts: Texts = { plain: [], html: [], seen: 0 };
	collect(message, texts, 0);
	return {
		from: decodeHeader(message.headers.get("from") ?? ""),
		subject: decodeHeader(message.headers.get("subject") ?? ""),
		body: (texts.plain.find(Boolean) ?? texts.html.find(Boolean) ?? "").trim(),
	};
}

/** The shape the pasted-message reader already understands. */
export function emlAsPaste(raw: string, limit: number) {
	const { from, subject, body } = parseEml(raw);
	if (!body && !subject) return "";
	return `From: ${from.replaceAll("\n", " ")}\nSubject: ${subject.replaceAll("\n", " ")}\n\n${body}`.slice(0, limit);
}
