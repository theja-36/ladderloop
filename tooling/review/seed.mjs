// Creates the synthetic demo account and workspace in the LOCAL review environment (start.sh). Every record is labelled
// SAMPLE or "(synthetic)"; none is a real listing, person or company, and no AI provider or job source produced any of it.
// Usage: node tooling/review/seed.mjs   (env: LOL_REVIEW_URL, default http://localhost:3100)
import { demoPassword, demoPasswordFile } from "./local-secrets.mjs";

const base = process.env.LOL_REVIEW_URL ?? "http://localhost:3100";
const EMAIL = "demo@lol-review.test";
const PASSWORD = demoPassword();
const USERNAME = "sample_reviewer";

let cookie = "";
const call = async (method, path, body) => {
	const response = await fetch(`${base}${path}`, {
		method,
		headers: { cookie, origin: base, "content-type": "application/json" },
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	const set = response.headers.getSetCookie?.() ?? [];
	if (set.length) cookie = set.map((c) => c.split(";")[0]).join("; ");
	const text = await response.text();
	if (!response.ok) throw new Error(`${method} ${path} -> ${response.status} ${text.slice(0, 300)}`);
	return text ? JSON.parse(text) : null;
};

let signedIn = false;
try {
	await call("POST", "/api/auth/sign-in/email", { email: EMAIL, password: PASSWORD });
	signedIn = true;
} catch {
	await call("POST", "/api/auth/sign-up/email", {
		name: "Sample Reviewer (synthetic demo)",
		email: EMAIL,
		password: PASSWORD,
		username: USERNAME,
		displayUsername: USERNAME,
		callbackURL: "/dashboard",
	});
}
/** A team with only the demo account in it. No second person, reviewer or review is made up. */
async function seedTeam() {
	if ((await call("GET", "/api/openapi/teams")).length) return;
	const { teamId } = await call("POST", "/api/openapi/teams", { name: "SAMPLE careers club (synthetic)" });
	await call("POST", "/api/openapi/teams/resources", {
		teamId,
		title: "SAMPLE interview checklist (synthetic)",
		url: "",
		note: "Typed in for this review. Two stories, one question to ask, the joining link.",
	});
	const [application] = await call("GET", "/api/openapi/applications");
	if (application)
		await call("POST", "/api/openapi/teams/board", { teamId, applicationId: application.id, shared: true });
}

/** The product-v3 screens: made-up records added once, so a screenshot shows a working page rather than an empty one. */
async function seedWorkspaceScreens() {
	if ((await call("GET", "/api/openapi/outreach")).contacts.length) return false;
	const applications = await call("GET", "/api/openapi/applications");
	const applied = applications.find((row) => row.company === "Sample Analytics (synthetic)");
	const fact = (text) =>
		call("POST", "/api/openapi/career/facts", {
			applicationId: null,
			text,
			category: "accomplishment",
			source: { kind: "manual", id: crypto.randomUUID(), quote: text },
		});
	const facts = [];
	for (const text of [
		"SAMPLE fact: built a weekly sales report for a course project.",
		"SAMPLE fact: tutored two students in spreadsheets (synthetic).",
	])
		facts.push(await fact(text));
	await call("PUT", "/api/openapi/evidence/repositories", {
		url: "https://github.com/sample-reviewer/sample-forecast",
		description: "SAMPLE repository typed for review. It does not exist.",
		languages: ["Python", "SQL"],
		topics: ["forecasting"],
		readme: "SAMPLE readme. Forecasts made-up sales with Python and a small SQL schema.",
	});
	const evidence = await call("GET", "/api/openapi/evidence/repositories");
	await call("POST", "/api/openapi/portfolio/generate", {
		title: "Sample Reviewer (synthetic)",
		factIds: facts.map((row) => row.id),
		repositoryIds: evidence.repositories.map((row) => row.id),
	});
	const contact = await call("POST", "/api/openapi/outreach/contacts", {
		name: "Sample Recruiter (synthetic)",
		role: "Hiring contact",
		company: "Sample Analytics (synthetic)",
		email: "recruiter@sample-analytics.example",
		emailSource: "SAMPLE: typed for this review. The address cannot receive mail.",
		confirmed: true,
	});
	await call("POST", "/api/openapi/outreach/drafts", {
		contactId: contact.id,
		applicationId: applied?.id ?? null,
		factIds: facts.slice(0, 1).map((row) => row.id),
	});
	await call("POST", "/api/openapi/application-updates/read", {
		message:
			"From: Talent <jobs@sample-analytics.example>\nSubject: Sample Analytics (synthetic)\n\nWe would like to invite you to an interview for the SAMPLE Junior Analyst role.",
	});
	await call("POST", "/api/openapi/readiness/resources", {
		skill: "SQL",
		url: "https://example.org/sample-sql-guide",
		note: "",
	});
	return true;
}

const existing = await call("GET", "/api/openapi/applications");
if (signedIn && existing.some((row) => row.company?.includes("(synthetic)"))) {
	const added = await seedWorkspaceScreens();
	await seedTeam();
	console.log(added ? "Added the newer screens' sample records." : "Demo workspace already exists; nothing changed.");
	process.exit(0);
}

// Region settings are separate concepts (D-009): where the person lives vs where they want to work.
await call("POST", "/api/auth/update-user", { residenceCountry: "IN" });
const profile = await call("GET", "/api/openapi/career/profile");
await call("PUT", "/api/openapi/career/profile", {
	...profile,
	targetRoles: ["Data analyst"],
	priorities: "SAMPLE profile text for review. Not a real person.",
	searchRegions: ["GB", "IE"],
});

const resumeId = await call("POST", "/api/openapi/resumes", {
	name: "SAMPLE Resume (synthetic)",
	tags: ["sample"],
	withSampleData: true,
});
const letter = await call("POST", "/api/openapi/cover-letters", {
	name: "SAMPLE Cover letter (synthetic)",
	recipient: "Hiring team (sample)",
	content:
		"<p>Dear hiring team,</p><p>SAMPLE TEXT written for this review workspace, not by an AI provider and not sent to anyone. It shows the cover-letter editor.</p><p>Kind regards,<br>Sample Reviewer</p>",
});
const soon = (days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

await call("POST", "/api/openapi/applications", {
	company: "Sample Co (synthetic)",
	role: "SAMPLE Data Analyst (saved job)",
	location: "Berlin",
	status: "saved",
	targetCountry: "DE",
	jobDescription:
		"SYNTHETIC SAMPLE, not a real listing. Typed in for this review. Looks for someone to analyse spreadsheets and write short reports.",
});
await call("POST", "/api/openapi/applications", {
	company: "Sample Labs (synthetic)",
	role: "SAMPLE Marketing Intern (saved internship)",
	opportunityKind: "internship",
	targetCountry: "DE",
	deadline: soon(14),
	jobDescription: "SYNTHETIC SAMPLE, not a real listing. Typed in for this review.",
});
const appliedId = await call("POST", "/api/openapi/applications", {
	company: "Sample Analytics (synthetic)",
	role: "SAMPLE Junior Analyst (applied, resume linked)",
	location: "London",
	status: "saved",
	targetCountry: "GB",
	resumeId,
	coverLetterId: letter.id,
	jobDescription: "SYNTHETIC SAMPLE, not a real listing. The resume and letter below are linked to this application.",
});
await call("PATCH", `/api/openapi/applications/${appliedId}`, { status: "applied" });
await call("POST", `/api/openapi/applications/${appliedId}/interviews`, {
	at: new Date(Date.now() + 3 * 86_400_000).toISOString(),
	kind: "technical",
	durationMinutes: 45,
	location: "Video call (sample)",
	notes: "SAMPLE interview record created for this review.",
	participants: [],
	audience: "panel",
	timezone: "UTC",
});

const offerApps = [];
for (const [company, role] of [
	["Sample Pound Ltd (synthetic)", "SAMPLE Analyst (offer in GBP)"],
	["Sample Euro GmbH (synthetic)", "SAMPLE Analyst (offer in EUR)"],
]) {
	offerApps.push(await call("POST", "/api/openapi/applications", { company, role, status: "offer" }));
}
const offer = (applicationId, currency, period, base) =>
	call("POST", "/api/openapi/career/offers", {
		applicationId,
		version: "written",
		currency,
		period,
		base,
		variable: null,
		variableConditions: "",
		equity: "",
		location: "",
		officeDays: null,
		leave: "",
		learning: null,
		respondBy: null,
	});
await offer(offerApps[0], "GBP", "month", 5200);
await offer(offerApps[1], "EUR", "year", 65000);

await seedWorkspaceScreens();
await seedTeam();
console.log("Demo workspace created.");
console.log(`  Sign in at ${base}/auth/login`);
console.log(`  Email:    ${EMAIL}`);
console.log(`  Password: in ${demoPasswordFile}   (synthetic demo account on this machine only)`);
