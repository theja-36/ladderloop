#!/usr/bin/env node
// OPTIONAL. Lets the owner see the operator pause/resume control in the local review environment.
//
// The control only exists for a registered source and only for an operator. The review environment has neither, because
// no real source is approved and nothing grants the operator role in the app on purpose. This script, run by you,
// (1) makes the synthetic demo account an operator in the local review database and (2) adds ONE fictional, unapproved
// source row. That source cannot be read: no registry entry permits it and fetching is switched off. Nothing is contacted.
//
//   node tooling/review/operator-demo.mjs          add them
//   node tooling/review/operator-demo.mjs --undo   remove them
import { Client } from "pg";
import { reviewDatabaseUrl } from "./local-secrets.mjs";

const url = reviewDatabaseUrl();
const EMAIL = "demo@lol-review.test";
const TOKEN = "review-synthetic-board";
const client = new Client({ connectionString: url });
await client.connect();
try {
	if (process.argv.includes("--undo")) {
		await client.query(`update "user" set role = 'user' where email = $1`, [EMAIL]);
		await client.query("delete from job_source where board_token = $1", [TOKEN]);
		console.log("Removed: the demo account is an ordinary account again and the fictional source is gone.");
	} else {
		await client.query(`update "user" set role = 'admin' where email = $1`, [EMAIL]);
		await client.query(
			`insert into job_source (id, adapter, board_token, label, registry_id)
			 select gen_random_uuid()::text, 'greenhouse', $1, 'Fictional board (review only, not readable)', 'greenhouse-board'
			  where not exists (select 1 from job_source where board_token = $1)`,
			[TOKEN],
		);
		console.log(
			"Done. Sign out and back in as the demo account, open Discover, then What's covered: the fictional source has a Pause reading control.",
		);
	}
} finally {
	await client.end();
}
