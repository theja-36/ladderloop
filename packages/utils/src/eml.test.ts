import { describe, expect, it } from "vite-plus/test";
import { emlAsPaste, parseEml } from "./eml";

// Synthetic messages only.
const utf8 = (value: string) => String.fromCharCode(...new TextEncoder().encode(value));

describe("reading a saved email file", () => {
	it("reads a plain message and its folded and encoded headers", () => {
		const raw = [
			"From: =?utf-8?B?SGlyaW5nIFRlYW0=?= <people@northwind.test>",
			"Subject: =?utf-8?Q?Interview_=E2=80=94_Graduate?=",
			" =?utf-8?Q?_Analyst?=",
			"Content-Type: text/plain; charset=utf-8",
			"",
			utf8("We would like to invite you to an interview. Ref £40."),
		].join("\r\n");
		expect(parseEml(raw)).toEqual({
			from: "Hiring Team <people@northwind.test>",
			subject: "Interview — Graduate Analyst",
			body: "We would like to invite you to an interview. Ref £40.",
		});
	});

	it("prefers the plain part, decodes it, and never opens an attachment", () => {
		const raw = [
			"From: a@northwind.test",
			"Subject: Update",
			'Content-Type: multipart/mixed; boundary="outer"',
			"",
			"preamble",
			"--outer",
			'Content-Type: multipart/alternative; boundary="inner"',
			"",
			"--inner",
			"Content-Type: text/html; charset=utf-8",
			"",
			"<p>HTML version</p>",
			"--inner",
			"Content-Type: text/plain; charset=iso-8859-1",
			"Content-Transfer-Encoding: quoted-printable",
			"",
			"Caf=E9 interview is con=",
			"firmed.",
			"--inner--",
			"--outer",
			"Content-Type: text/plain",
			"Content-Disposition: attachment; filename=secret.txt",
			"",
			"ATTACHMENT TEXT",
			"--outer--",
		].join("\r\n");
		expect(parseEml(raw).body).toBe("Café interview is confirmed.");
		expect(emlAsPaste(raw, 20_000)).not.toContain("ATTACHMENT");
	});

	it("turns an HTML-only base64 message into words, without scripts or styles", () => {
		const html =
			"<html><head><style>p{}</style></head><body><script>x()</script><p>You were not selected.</p></body></html>";
		const raw = `Subject: Result\nContent-Type: text/html\nContent-Transfer-Encoding: base64\n\n${btoa(html)}`;
		expect(parseEml(raw).body).toBe("You were not selected.");
	});

	it("says nothing for a file that is not an email, and keeps to the length asked", () => {
		expect(emlAsPaste("", 100)).toBe("");
		expect(emlAsPaste(`Subject: s\n\n${"word ".repeat(100)}`, 50)).toHaveLength(50);
	});

	it("stops at deeply nested parts instead of recursing without end", () => {
		let raw = "Content-Type: text/plain\n\ndeep";
		for (let depth = 0; depth < 12; depth++)
			raw = `Content-Type: multipart/mixed; boundary=b${depth}\n\n--b${depth}\n${raw}\n--b${depth}--`;
		expect(parseEml(raw).body).toBe("");
	});
});
