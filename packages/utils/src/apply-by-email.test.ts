import { describe, expect, it } from "vite-plus/test";
import { applyByEmail } from "./apply-by-email";

const base = { company: "Northwind Ltd", listingUrl: "https://careers.northwind.test/jobs/1", applyUrl: null };

describe("applyByEmail", () => {
	it("finds the employer's address when the posting asks for applications by email", () => {
		expect(
			applyByEmail({ ...base, description: "To apply, send your CV and a short cover letter to jobs@northwind.test." }),
		).toEqual({ address: "jobs@northwind.test", reason: "posting" });
		expect(
			applyByEmail({ ...base, description: "", applyUrl: "mailto:Hiring@Northwind.test?subject=Analyst" }),
		).toEqual({
			address: "hiring@northwind.test",
			reason: "mailto",
		});
	});

	it("accepts the employer's name in the domain when the listing is on another site", () => {
		expect(
			applyByEmail({
				company: "Northwind Ltd",
				listingUrl: "https://boards.example.test/northwind/1",
				applyUrl: null,
				description: "Applications should be emailed to talent@northwindgroup.test",
			}),
		)?.toMatchObject({ address: "talent@northwindgroup.test" });
	});

	it("refuses free-mail addresses, other organisations' domains and addresses with no request to apply", () => {
		expect(applyByEmail({ ...base, description: "Send your CV to northwind.hiring@gmail.com" })).toBeNull();
		expect(applyByEmail({ ...base, description: "Send your resume to cv@quickjobs.test" })).toBeNull();
		expect(applyByEmail({ ...base, description: "Questions about benefits? Write to hr@northwind.test." })).toBeNull();
		expect(applyByEmail({ ...base, description: "", applyUrl: "https://careers.northwind.test/apply" })).toBeNull();
	});
});
