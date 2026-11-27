import type { E2EAccount } from "./data";
import { Pool } from "pg";

function getDatabaseUrl() {
	const databaseUrl = process.env.DATABASE_URL;
	if (!databaseUrl) throw new Error("DATABASE_URL is required for E2E cleanup.");

	return databaseUrl;
}

export async function deleteE2EUser(account: E2EAccount) {
	const pool = new Pool({ connectionString: getDatabaseUrl() });

	try {
		await pool.query('delete from "user" where email = $1 or username = $2', [account.email, account.username]);
	} finally {
		await pool.end();
	}
}

/** Test-only helpers for the operator journey. They touch only this run's disposable database. */
export async function withDatabase<T>(run: (pool: Pool) => Promise<T>): Promise<T> {
	const pool = new Pool({ connectionString: getDatabaseUrl() });
	try {
		return await run(pool);
	} finally {
		await pool.end();
	}
}

/** A fictional, unapproved board. It cannot be read: no registry entry approves it and fetching is switched off. */
export function createSyntheticSource(token: string, label: string): Promise<string> {
	return withDatabase(async (pool) => {
		const { rows } = await pool.query(
			`insert into job_source (id, adapter, board_token, label, registry_id)
			 values (gen_random_uuid()::text, 'greenhouse', $1, $2, 'greenhouse-board') returning id`,
			[token, label],
		);
		return String(rows[0].id);
	});
}

export function deleteSyntheticSource(id: string) {
	return withDatabase((pool) => pool.query("delete from job_source where id = $1", [id]));
}

/** The controlled operator fixture: the role is a database fact, there is deliberately no in-app way to grant it. */
export function makeOperator(email: string) {
	return withDatabase((pool) => pool.query(`update "user" set role = 'admin' where email = $1`, [email]));
}

export function sourcePausedAt(id: string): Promise<Date | null> {
	return withDatabase(async (pool) => {
		const { rows } = await pool.query("select paused_at from job_source where id = $1", [id]);
		return rows[0]?.paused_at ?? null;
	});
}
