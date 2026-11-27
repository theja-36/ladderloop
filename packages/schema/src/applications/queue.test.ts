import { describe, expect, it } from "vite-plus/test";
import { addressKey } from "./queue";

describe("addressKey", () => {
	it("reads one posting written two ways as one", () => {
		const key = addressKey("https://jobs.lever.co/fictional/1234");
		expect(addressKey("https://JOBS.lever.co/fictional/1234/apply?lever-source=x&utm_medium=y")).toBe(key);
		expect(addressKey("https://jobs.lever.co/fictional/1234/")).toBe(key);
	});

	it("keeps parameters that name the job", () => {
		expect(addressKey("https://example.com/careers?gh_jid=1")).not.toBe(
			addressKey("https://example.com/careers?gh_jid=2"),
		);
		expect(addressKey("not a url")).toBeNull();
		expect(addressKey(null)).toBeNull();
	});
});
