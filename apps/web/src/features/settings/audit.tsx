import type { AuditCategory, AuditLog } from "@reactive-resume/schema/operators";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { Label } from "@reactive-resume/ui/components/label";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { SettingsSection } from "./section";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { orpc } from "@/libs/orpc/client";

type Entry = AuditLog["entries"][number];
type Filter = AuditCategory | "";

const FILTERS: Filter[] = ["", "roles", "bans", "sources", "boards", "registers"];

const filterLabel = (filter: Filter) => {
	switch (filter) {
		case "roles":
			return t`Operator roles`;
		case "bans":
			return t`Bans`;
		case "sources":
			return t`Job sources`;
		case "boards":
			return t`Boards`;
		case "registers":
			return t`Sponsor registers`;
		default:
			return t`Everything`;
	}
};

const when = (iso: string) => new Date(iso).toLocaleString();

/** What happened, in one sentence; the operator's own words (reason, note, scope) follow it. */
function summary(entry: Entry) {
	const who = entry.actorName ?? t`An operator`;
	const what = entry.subject;
	switch (entry.kind) {
		case "operator.grant":
			return t`${who} made ${what} an operator`;
		case "operator.revoke":
			return t`${who} removed ${what} as an operator`;
		case "account.ban":
			return entry.until ? t`${who} banned ${what} until ${when(entry.until)}` : t`${who} banned ${what} until lifted`;
		case "account.lift":
			return t`${who} lifted ${what}'s ban`;
		case "source.approve":
			return t`${who} approved ${what}`;
		case "source.revoke":
			return t`${who} revoked the approval of ${what}`;
		case "source.terms":
			return t`${who} edited the terms of ${what}`;
		case "board.add":
			return t`${who} added the board ${what}`;
		case "board.update":
			return entry.count === null
				? t`${who} renamed the board ${what}`
				: t`${who} set the board ${what} to be read every ${entry.count} minutes`;
		case "board.retire":
			return t`${who} stopped the board ${what} and closed ${entry.count ?? 0} listings`;
		case "board.remove":
			return t`${who} removed the board ${what}`;
		case "board.read":
			return t`${who} read the board ${what} now`;
		case "board.pause":
			return t`${who} paused the board ${what}`;
		case "board.resume":
			return t`${who} resumed the board ${what}`;
		case "register.import":
			return t`${who} imported ${entry.count ?? 0} lines into ${what}`;
		case "register.remove":
			return t`${who} removed the ${what} sponsor register (${entry.count ?? 0} lines)`;
	}
}

const AREA: Record<Entry["kind"], AuditCategory> = {
	"operator.grant": "roles",
	"operator.revoke": "roles",
	"account.ban": "bans",
	"account.lift": "bans",
	"source.approve": "sources",
	"source.revoke": "sources",
	"source.terms": "sources",
	"board.add": "boards",
	"board.update": "boards",
	"board.retire": "boards",
	"board.remove": "boards",
	"board.read": "boards",
	"board.pause": "boards",
	"board.resume": "boards",
	"register.import": "registers",
	"register.remove": "registers",
};

function detailText(entry: Entry) {
	if (!entry.detail) return null;
	if (entry.kind === "board.read") return t`Result: ${entry.detail}`;
	if (entry.kind === "register.import") return t`File: ${entry.detail}`;
	if (entry.kind === "source.approve") return t`Scope: ${entry.detail}`;
	return entry.detail;
}

function EntryRow({ entry }: { entry: Entry }) {
	const detail = detailText(entry);
	return (
		<li className="grid gap-1 py-2.5 first:pt-0 last:pb-0">
			<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
				<Badge variant="neutral">{filterLabel(AREA[entry.kind])}</Badge>
				<time dateTime={entry.at} className="text-[13px]/[18px] text-ink-3">
					{when(entry.at)}
				</time>
			</div>
			<p className="text-sm/5 [overflow-wrap:anywhere] text-ink">{summary(entry)}</p>
			{detail && <p className="text-[13px]/[18px] [overflow-wrap:anywhere] text-ink-2">{detail}</p>}
		</li>
	);
}

/** Operators only: the server refuses everyone else, and the page says so. */
export function AuditSettings() {
	const [filter, setFilter] = useState<Filter>("");
	const log = useInfiniteQuery({
		...orpc.operators.audit.infiniteOptions({
			input: (cursor: string | undefined) => ({
				...(filter ? { category: filter } : {}),
				...(cursor ? { cursor } : {}),
			}),
			initialPageParam: undefined as string | undefined,
			getNextPageParam: (page) => page.nextCursor ?? undefined,
		}),
		retry: false,
	});
	const header = (
		<SettingsSection
			title={<Trans>Audit log</Trans>}
			description={
				<Trans>
					What operators did, newest first: role changes, bans, source approvals and terms, board actions and sponsor
					registers. Entries can't be edited or removed here.
				</Trans>
			}
		>
			<div className="grid max-w-xs gap-1">
				<Label htmlFor="audit-filter">
					<Trans>Show</Trans>
				</Label>
				<NativeSelect id="audit-filter" value={filter} onChange={(event) => setFilter(event.target.value as Filter)}>
					{FILTERS.map((value) => (
						<option key={value} value={value}>
							{filterLabel(value)}
						</option>
					))}
				</NativeSelect>
			</div>
		</SettingsSection>
	);
	if (log.isPending)
		return (
			<div className="grid gap-6">
				{header}
				<CareerLoading />
			</div>
		);
	if (log.isError) {
		if ((log.error as { code?: string })?.code === "FORBIDDEN")
			return (
				<p className="card p-5 text-sm/6 text-ink-2">
					<Trans>Only an operator account can read the audit log.</Trans>
				</p>
			);
		return <CareerLoadError onRetry={() => void log.refetch()} />;
	}
	const entries = log.data.pages.flatMap((page) => page.entries);
	return (
		<div className="grid gap-6">
			{header}
			{entries.length === 0 ? (
				<p className="card p-4 text-sm/5 text-ink-3">
					<Trans>Nothing recorded yet.</Trans>
				</p>
			) : (
				<ul className="grid divide-y divide-line card p-4" data-testid="audit-entries">
					{entries.map((entry) => (
						<EntryRow key={entry.id} entry={entry} />
					))}
				</ul>
			)}
			{log.hasNextPage && (
				<Button
					variant="secondary"
					size="sm"
					className="w-fit"
					disabled={log.isFetchingNextPage}
					onClick={() => void log.fetchNextPage()}
				>
					{log.isFetchingNextPage ? <Trans>Loading…</Trans> : <Trans>Show older</Trans>}
				</Button>
			)}
		</div>
	);
}
