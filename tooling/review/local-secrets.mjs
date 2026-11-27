// Passwords for the LOCAL review environment. They are generated on this machine and kept outside the repository, in
// $LOL_REVIEW_HOME (default ~/.lol-review), so none is ever committed.
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const state = process.env.LOL_REVIEW_HOME ?? join(homedir(), ".lol-review");

function secret(name, create) {
	const file = join(state, name);
	if (existsSync(file)) return readFileSync(file, "utf8").trim();
	mkdirSync(state, { recursive: true });
	const value = create();
	writeFileSync(file, `${value}\n`, { mode: 0o600 });
	return value;
}

export const demoPasswordFile = join(state, "demo-password");

/** The synthetic demo account's password. */
export const demoPassword = () => secret("demo-password", () => `Demo-${randomBytes(12).toString("base64url")}-1a`);

/** The review database's address. start.sh writes the password; without it there is no review environment. */
export function reviewDatabaseUrl() {
	if (process.env.LOL_REVIEW_DB) return process.env.LOL_REVIEW_DB;
	const password = secret("db-password", () => {
		throw new Error("No review database yet: run tooling/review/start.sh first.");
	});
	return `postgresql://postgres:${password}@127.0.0.1:55911/postgres`;
}
