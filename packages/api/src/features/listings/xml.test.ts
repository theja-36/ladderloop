import { describe, expect, it } from "vite-plus/test";
import { childrenNamed, childText, parseXml, XmlError } from "./xml";

describe("parseXml", () => {
	it("reads elements, attributes, entities and CDATA, and skips comments and the declaration", () => {
		const root = parseXml(
			`<?xml version="1.0" encoding="UTF-8"?>\n<!-- feed --><feed><item kind='a'><name>Tom &amp; Jerry &#8364;</name><body><![CDATA[<p>x & y</p>]]></body></item><item/></feed>`,
		);
		expect(root.name).toBe("feed");
		const items = childrenNamed(root, "item");
		expect(items).toHaveLength(2);
		expect(items[0]?.attributes).toEqual({ kind: "a" });
		expect(childText(items[0], "name")).toBe("Tom & Jerry €");
		expect(childText(items[0], "body")).toBe("<p>x & y</p>");
		expect(childText(items[1], "name")).toBeNull();
	});
	it("refuses document type declarations, so no entity can expand", () => {
		expect(() => parseXml('<!DOCTYPE a [<!ENTITY x "xx">]><a>&x;</a>')).toThrow(XmlError);
	});
	it("refuses broken nesting, stray text and several roots", () => {
		expect(() => parseXml("<a><b></a></b>")).toThrow(XmlError);
		expect(() => parseXml("<a>1 < 2</a>")).toThrow(XmlError);
		expect(() => parseXml("<a/><b/>")).toThrow(XmlError);
		expect(() => parseXml("<a>")).toThrow(XmlError);
	});
	it("leaves unknown entities as written", () => {
		expect(parseXml("<a>&nbsp;</a>").text).toBe("&nbsp;");
	});
});
