import { describe, expect, it } from "vite-plus/test";
import { postingSignals } from "./posting-signals";
import { sponsorshipWording } from "./sponsorship";

const now = new Date("2026-11-27T12:00:00Z");
const full = "We build tools for schools. ".repeat(20);
const base = { company: "Northwind", description: full, hasPay: true, hasLocation: true };
const codes = (facts: Partial<Parameters<typeof postingSignals>[0]>) =>
	postingSignals({ ...base, ...facts }, now).map((signal) => signal.code);

describe("posting signals", () => {
	it("says nothing about a complete, recent posting", () => {
		expect(codes({ postedAt: "2026-11-20", deadline: "2026-12-01", lastCheckedAt: "2026-11-26" })).toEqual([]);
	});

	it("does not treat an unknown date as old", () => {
		expect(codes({ postedAt: null, lastCheckedAt: null })).toEqual([]);
	});

	it("names age, closing, repost, duplicates and missing details", () => {
		expect(
			codes({
				description: "Apply now.",
				postedAt: "2026-09-01",
				lastCheckedAt: "2026-11-01",
				deadline: "2026-11-01",
				earlierClosed: 2,
				alsoListed: 1,
				hasPay: false,
				hasLocation: false,
			}),
		).toEqual(["deadline-passed", "reposted", "not-rechecked", "old", "also-listed", "thin", "no-pay", "no-location"]);
	});

	it("quotes a request for money or a chat app, and leaves a refusal of fees alone", () => {
		const asked = postingSignals(
			{ ...base, description: `${full}\nPay a refundable deposit to join. Message us on WhatsApp to apply.` },
			now,
		);
		expect(asked).toEqual([
			{ code: "asks-payment", level: "check", quote: "Pay a refundable deposit to join." },
			{ code: "chat-app-contact", level: "check", quote: "Message us on WhatsApp to apply." },
		]);
		expect(codes({ description: `${full} We never charge an application fee.` })).toEqual([]);
		expect(codes({ description: `${full} You will build our Telegram integration.` })).toEqual([]);
	});

	it("marks an employer that isn't named", () => {
		expect(codes({ company: "Confidential" })).toEqual(["unclear-employer"]);
		expect(codes({ description: `${full} Our client is hiring.` })).toEqual(["unclear-employer"]);
	});

	it("keeps silence about sponsorship separate from refusal", () => {
		expect(sponsorshipWording(full)).toBe("silent");
		expect(sponsorshipWording(null)).toBe("silent");
		expect(sponsorshipWording("Visa sponsorship is available.")).toBe("offers");
		expect(sponsorshipWording("We can’t offer visa sponsorship.")).toBe("denies");
		expect(sponsorshipWording("Sponsorship is available. We are unable to sponsor interns.")).toBe("both");
	});
});
