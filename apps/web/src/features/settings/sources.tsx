import type { SourceAdminView } from "@reactive-resume/schema/source-admin";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { RUN_OUTCOMES } from "@reactive-resume/schema/source-admin";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { Checkbox } from "@reactive-resume/ui/components/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@reactive-resume/ui/components/dialog";
import { Input } from "@reactive-resume/ui/components/input";
import { Label } from "@reactive-resume/ui/components/label";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { cn } from "@reactive-resume/utils/style";
import { SettingsSection } from "./section";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

type Source = SourceAdminView["sources"][number];

const statusText = (status: Source["status"]) =>
	({
		"not-applicable": t`No approval needed`,
		unreviewed: t`Terms not yet reviewed`,
		permitted: t`Permitted in the registry`,
		"licence-required": t`Licence required`,
		prohibited: t`Prohibited`,
	})[status];

const gateText = (gate: Source["gate"]) =>
	({
		allowed: t`Reading allowed`,
		"unknown-source": t`Not in the registry`,
		"not-approved": t`Waiting for approval`,
		"no-adapter": t`No reader built`,
		"operator-off": t`Approved; reading is switched off for this deployment`,
	})[gate];

/** Why an entry can't be approved here, in words; null when it simply needs no approval. */
const blockedText = (source: Source) => {
	if (source.kind === "user-provided" || source.kind === "synthetic") return null;
	if (source.kind === "arbitrary-url") return t`Never read, by policy`;
	if (source.status === "prohibited") return t`Its terms forbid this use`;
	if (source.adapter !== "available") return t`No reader built`;
	return null;
};

const evidenceText = (kind: string) =>
	({
		"vendor-docs": t`Documentation`,
		terms: t`Terms`,
		licence: t`Licence`,
		"written-permission": t`Written permission`,
	})[kind] ?? kind;

/** Opens a link only when it is a web address; registry references can also be files in docs/. */
function Reference({ reference }: { reference: string }) {
	if (reference.startsWith("https://"))
		return (
			<a href={reference} target="_blank" rel="noreferrer" className="link [overflow-wrap:anywhere]">
				{reference.replace(/^https:\/\//, "")}
			</a>
		);
	return <code className="text-[13px] [overflow-wrap:anywhere]">{reference}</code>;
}

function useRefresh() {
	const queryClient = useQueryClient();
	return () => queryClient.invalidateQueries({ queryKey: orpc.discover.sources.admin.key() });
}

function ApproveDialog({ source, onClose }: { source: Source; onClose: () => void }) {
	const refresh = useRefresh();
	const [scope, setScope] = useState(
		t`Show ${source.label} listings to signed-in ${appName} users, credited to the source, with a link to apply on the source's own page.`,
	);
	const [licence, setLicence] = useState("");
	const [note, setNote] = useState("");
	const [confirmed, setConfirmed] = useState(false);
	const approve = useMutation({
		...orpc.discover.sources.approve.mutationOptions(),
		onSuccess: async () => {
			await refresh();
			onClose();
		},
		onError: (error) => toastError(error, t`Couldn't record the approval. Try again.`),
	});
	const ready = confirmed && scope.trim().length >= 10 && (!source.needsLicence || licence.trim().length > 0);
	return (
		<Dialog open onOpenChange={(open) => !open && !approve.isPending && onClose()}>
			<DialogContent closeLabel={t`Close`} className="max-h-[85svh] overflow-y-auto sm:max-w-[600px]">
				<DialogHeader>
					<DialogTitle>
						<Trans>Approve {source.label}</Trans>
					</DialogTitle>
					<DialogDescription>
						<Trans>
							Your name and the time are recorded with this approval. Nothing is read until reading is also switched on
							for this deployment.
						</Trans>
					</DialogDescription>
				</DialogHeader>
				<form
					className="grid gap-4"
					onSubmit={(event) => {
						event.preventDefault();
						if (!ready) return;
						approve.mutate({
							registryId: source.id,
							scope: scope.trim(),
							licenceReference: source.needsLicence ? licence.trim() : null,
							note: note.trim() || null,
						});
					}}
				>
					{source.restrictions.length > 0 && (
						<div className="grid gap-1.5">
							<p className="text-sm font-medium text-ink">
								<Trans>The source's restrictions</Trans>
							</p>
							<ul className="grid list-disc gap-1 ps-5 text-sm/5 text-ink-2">
								{source.restrictions.map((restriction) => (
									<li key={restriction}>{restriction}</li>
								))}
							</ul>
						</div>
					)}
					<div className="grid gap-1.5">
						<Label htmlFor="approve-scope">
							<Trans>What the approval covers</Trans>
						</Label>
						<Textarea id="approve-scope" rows={3} value={scope} onChange={(event) => setScope(event.target.value)} />
					</div>
					{source.needsLicence && (
						<div className="grid gap-1.5">
							<Label htmlFor="approve-licence">
								<Trans>Licence or written permission you rely on</Trans>
							</Label>
							<Input
								id="approve-licence"
								value={licence}
								placeholder={t`e.g. agreement number and date`}
								onChange={(event) => setLicence(event.target.value)}
							/>
						</div>
					)}
					<div className="grid gap-1.5">
						<Label htmlFor="approve-note">
							<Trans>Note (optional)</Trans>
						</Label>
						<Input
							id="approve-note"
							value={note}
							placeholder={t`What you checked, or who agreed`}
							onChange={(event) => setNote(event.target.value)}
						/>
					</div>
					<label htmlFor="approve-confirm" className="flex items-start gap-2.5 text-sm/5 text-ink-2">
						<Checkbox
							id="approve-confirm"
							checked={confirmed}
							onCheckedChange={(checked) => setConfirmed(checked === true)}
						/>
						<span>
							<Trans>
								I read this source's terms and evidence, and {appName} will meet every restriction listed above.
							</Trans>
						</span>
					</label>
					<DialogFooter>
						<Button type="button" variant="ghost" onClick={onClose} disabled={approve.isPending}>
							<Trans>Cancel</Trans>
						</Button>
						<Button type="submit" disabled={!ready || approve.isPending}>
							<Trans>Record approval</Trans>
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

function AddBoard({ source }: { source: Source }) {
	const refresh = useRefresh();
	const [adapter, setAdapter] = useState(source.boardAdapters[0]?.id ?? "");
	const [token, setToken] = useState("");
	const [label, setLabel] = useState("");
	const add = useMutation({
		...orpc.discover.sources.addBoard.mutationOptions(),
		onSuccess: async () => {
			setToken("");
			setLabel("");
			await refresh();
		},
		onError: (error) => toastError(error, t`Couldn't add this board. Try again.`),
	});
	const example = source.boardAdapters.find((entry) => entry.id === adapter)?.example;
	return (
		<form
			className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
			onSubmit={(event) => {
				event.preventDefault();
				if (token.trim()) add.mutate({ adapter, token: token.trim(), label: label.trim() });
			}}
		>
			{source.boardAdapters.length > 1 && (
				<NativeSelect
					aria-label={t`Reader`}
					value={adapter}
					onChange={(event) => setAdapter(event.target.value)}
					className="sm:col-span-3"
				>
					{source.boardAdapters.map((entry) => (
						<option key={entry.id} value={entry.id}>
							{entry.id}
						</option>
					))}
				</NativeSelect>
			)}
			<div className="grid gap-1">
				<Label htmlFor={`board-${source.id}`} className="text-[13px] text-ink-3">
					<Trans>Board</Trans>
				</Label>
				<Input
					id={`board-${source.id}`}
					value={token}
					placeholder={example ?? ""}
					onChange={(event) => setToken(event.target.value)}
				/>
			</div>
			<div className="grid gap-1">
				<Label htmlFor={`board-label-${source.id}`} className="text-[13px] text-ink-3">
					<Trans>Name (optional)</Trans>
				</Label>
				<Input id={`board-label-${source.id}`} value={label} onChange={(event) => setLabel(event.target.value)} />
			</div>
			<Button type="submit" variant="secondary" size="sm" disabled={!token.trim() || add.isPending}>
				<Trans>Add board</Trans>
			</Button>
		</form>
	);
}

type Board = Source["boards"][number];

const runText = (outcome: string) =>
	({
		ok: t`read fine`,
		partial: t`partly read; nothing was closed because of it`,
		unchanged: t`unchanged since the last read`,
		quarantined: t`read but not trusted; nothing was stored`,
		error: t`failed`,
	})[outcome] ?? outcome;

const skipText = (reason: string) =>
	({
		"not-approved": t`Not read: this source isn't approved.`,
		"no-adapter": t`Not read: there is no reader for it.`,
		"operator-off": t`Not read: reading is switched off for this deployment.`,
		"not-configured": t`Not read: a setting this source needs isn't set.`,
		"invalid-board": t`Not read: the reader doesn't accept this board name, so the board was paused.`,
		"host-budget": t`Not read: this source's request budget is used up for now. Try again in a minute.`,
		"unknown-source": t`Not read: this board's reader isn't known.`,
	})[reason] ?? t`Not read (${reason}).`;

/** The poller's outcome for one read, loosely: each status carries some of these. */
type ReadResult = { status: string; reason?: string; inserted?: number; closed?: number; blocked?: boolean };

const resultText = (result: ReadResult) => {
	if (result.status === "skipped") return skipText(result.reason ?? "");
	if (result.status === "unchanged") return t`Read: nothing changed since the last read.`;
	if (result.status === "quarantined") {
		const why = result.reason ?? "";
		return result.blocked
			? t`Read but not trusted (${why}). After repeated failures the board was stopped.`
			: t`Read but not trusted (${why}); nothing was stored or closed.`;
	}
	if (result.status === "error")
		return result.blocked
			? t`The read failed again, so the board was stopped. Fix the cause, then resume it.`
			: t`The read failed. It will be retried later.`;
	const added = result.inserted ?? 0;
	const closed = result.closed ?? 0;
	return result.status === "partial"
		? t`Partly read: ${added} new, ${closed} closed. Some postings wait for the next read.`
		: t`Read: ${added} new, ${closed} closed.`;
};

const INTERVALS = [15, 30, 60, 180, 360, 720, 1440, 10_080] as const;

const intervalText = (minutes: number) =>
	minutes < 60
		? t`every ${minutes} minutes`
		: minutes < 1440
			? minutes === 60
				? t`every hour`
				: t`every ${minutes / 60} hours`
			: minutes === 1440
				? t`every day`
				: t`every ${Math.round(minutes / 1440)} days`;

function EditBoardDialog({ board, onClose }: { board: Board; onClose: () => void }) {
	const refresh = useRefresh();
	const current = Math.round(board.pollIntervalSeconds / 60);
	const [label, setLabel] = useState(board.label);
	const [minutes, setMinutes] = useState(current);
	const save = useMutation({
		...orpc.discover.sources.updateBoard.mutationOptions(),
		onSuccess: async () => {
			await refresh();
			onClose();
		},
		onError: (error) => toastError(error, t`Couldn't save this board. Try again.`),
	});
	const options = (INTERVALS as readonly number[]).includes(current)
		? INTERVALS
		: [...INTERVALS, current].sort((a, b) => a - b);
	return (
		<Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
			<DialogContent closeLabel={t`Close`} className="sm:max-w-[480px]">
				<DialogHeader>
					<DialogTitle>
						<Trans>Edit board {board.token}</Trans>
					</DialogTitle>
					<DialogDescription>
						<Trans>The board name itself can't change; add a new board for a different search or employer.</Trans>
					</DialogDescription>
				</DialogHeader>
				<form
					className="grid gap-4"
					onSubmit={(event) => {
						event.preventDefault();
						if (label.trim()) save.mutate({ id: board.id, label: label.trim(), intervalMinutes: minutes });
					}}
				>
					<div className="grid gap-1.5">
						<Label htmlFor="board-edit-label">
							<Trans>Name</Trans>
						</Label>
						<Input id="board-edit-label" value={label} onChange={(event) => setLabel(event.target.value)} />
					</div>
					<div className="grid gap-1.5">
						<Label htmlFor="board-edit-interval">
							<Trans>How often to read it</Trans>
						</Label>
						<NativeSelect
							id="board-edit-interval"
							value={String(minutes)}
							onChange={(event) => setMinutes(Number(event.target.value))}
						>
							{options.map((value) => (
								<option key={value} value={value}>
									{intervalText(value)}
								</option>
							))}
						</NativeSelect>
					</div>
					<DialogFooter>
						<Button type="button" variant="ghost" onClick={onClose} disabled={save.isPending}>
							<Trans>Cancel</Trans>
						</Button>
						<Button type="submit" disabled={!label.trim() || save.isPending}>
							<Trans>Save</Trans>
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

function BoardRow({
	board,
	onHistory,
	sourceLabel,
}: {
	board: Board;
	onHistory: () => void;
	/** Shown in the all-boards list, where rows from every source sit together. */
	sourceLabel?: string;
}) {
	const [editing, setEditing] = useState(false);
	const refreshBoards = useRefresh();
	const [result, setResult] = useState<string | null>(null);
	const retire = useMutation({
		...orpc.discover.sources.retireBoard.mutationOptions(),
		onSuccess: async (done) => {
			setResult(t`Stopped. ${done.closed} open listings were closed; saved and applied ones stay with their owners.`);
			await refreshBoards();
		},
		onError: (error) => toastError(error, t`Couldn't stop this board. Try again.`),
	});
	const remove = useMutation({
		...orpc.discover.sources.removeBoard.mutationOptions(),
		onSuccess: () => refreshBoards(),
		onError: (error) => toastError(error, t`Couldn't remove this board.`),
	});
	const refresh = refreshBoards;
	const read = useMutation({
		...orpc.discover.sources.readNow.mutationOptions(),
		onSuccess: async (outcome) => {
			setResult(resultText(outcome as ReadResult));
			await refresh();
		},
		onError: (error) => toastError(error, t`Couldn't read this board. Try again.`),
	});
	const pause = useMutation({
		...orpc.discover.sources.setPaused.mutationOptions(),
		onSuccess: refresh,
		onError: (error) => toastError(error, t`Couldn't change this board. Try again.`),
	});
	const paused = board.pausedAt !== null;
	// The time the row was drawn; the list refreshes after every action, so this stays current enough.
	const [drawnAt] = useState(() => Date.now());
	const waiting = board.backoffUntil !== null && new Date(board.backoffUntil).getTime() > drawnAt;
	return (
		<li className="grid gap-1 rounded-xl border border-line p-3" data-testid={`board-${board.token}`}>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
					{sourceLabel && <span className="font-medium text-ink">{sourceLabel}</span>}
					<code className="text-[13px] [overflow-wrap:anywhere]">{board.token}</code>
					{board.label !== board.token && <span className="text-ink-3">{board.label}</span>}
					{paused && (
						<Badge variant="neutral">
							<Trans>Paused</Trans>
						</Badge>
					)}
					{board.lastStatus === "blocked" && (
						<Badge variant="danger">
							<Trans>Stopped after failures</Trans>
						</Badge>
					)}
				</span>
				<span className="flex flex-wrap items-center gap-2">
					<Button
						size="sm"
						variant="secondary"
						disabled={read.isPending || paused || waiting || board.lastStatus === "blocked"}
						onClick={() => {
							setResult(null);
							read.mutate({ id: board.id });
						}}
					>
						{read.isPending ? <Trans>Reading…</Trans> : <Trans>Read now</Trans>}
					</Button>
					<Button
						size="sm"
						variant="ghost"
						disabled={pause.isPending}
						onClick={() => pause.mutate({ id: board.id, paused: !paused && board.lastStatus !== "blocked" })}
					>
						{paused || board.lastStatus === "blocked" ? <Trans>Resume</Trans> : <Trans>Pause</Trans>}
					</Button>
					<Button size="sm" variant="ghost" onClick={onHistory}>
						<Trans>History</Trans>
					</Button>
					<Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
						<Trans>Edit</Trans>
					</Button>
					{!paused && (
						<Button
							size="sm"
							variant="ghost"
							disabled={retire.isPending}
							onClick={() => {
								if (
									window.confirm(
										t`Stop ${board.token} and close its open listings? People keep what they saved or applied to. You can resume it later.`,
									)
								)
									retire.mutate({ id: board.id });
							}}
						>
							<Trans>Stop and close</Trans>
						</Button>
					)}
					<Button
						size="sm"
						variant="ghost"
						disabled={remove.isPending || board.inUse > 0}
						title={
							board.inUse > 0
								? t`People have saved or applied to listings from this board. Stop and close it instead.`
								: undefined
						}
						onClick={() => {
							if (
								window.confirm(
									t`Remove ${board.token} with its ${board.listingCount} listings and its read history? This can't be undone.`,
								)
							)
								remove.mutate({ id: board.id });
						}}
					>
						<Trans>Remove</Trans>
					</Button>
				</span>
			</div>
			<span className="text-[13px]/[18px] text-ink-3">
				{[
					intervalText(Math.round(board.pollIntervalSeconds / 60)),
					!paused && board.nextPollAt ? t`next read ${new Date(board.nextPollAt).toLocaleString()}` : null,
					t`${board.listingCount} listings stored`,
					board.inUse > 0 ? t`${board.inUse} people have saved or applied to them` : null,
					board.consecutiveFailures > 0 ? t`${board.consecutiveFailures} failed reads in a row` : null,
				]
					.filter(Boolean)
					.join(" · ")}
			</span>
			<span className="text-[13px]/[18px] text-ink-3">
				{board.lastRun
					? t`${board.openCount} open · last read ${new Date(board.lastRun.at).toLocaleString()}, ${runText(board.lastRun.outcome)}`
					: t`Not read yet`}
				{waiting && board.backoffUntil && (
					<>
						{" · "}
						<Trans>the source asked to wait until {new Date(board.backoffUntil).toLocaleString()}</Trans>
					</>
				)}
			</span>
			{result && (
				<p role="status" className="text-[13px]/[18px] text-ink-2">
					{result}
				</p>
			)}
			{editing && <EditBoardDialog board={board} onClose={() => setEditing(false)} />}
		</li>
	);
}

function AllBoards({
	boards,
	onHistory,
}: {
	boards: (Board & { sourceLabel: string })[];
	onHistory: (boardId: string) => void;
}) {
	const [query, setQuery] = useState("");
	const [filter, setFilter] = useState<"all" | "attention" | "paused">("all");
	const needle = query.trim().toLowerCase();
	const shown = boards.filter((board) => {
		if (needle && !`${board.sourceLabel} ${board.token} ${board.label}`.toLowerCase().includes(needle)) return false;
		if (filter === "paused") return board.pausedAt !== null;
		if (filter === "attention")
			return board.lastStatus === "blocked" || board.lastStatus === "quarantined" || board.consecutiveFailures > 0;
		return true;
	});
	return (
		<SettingsSection
			id="all-boards"
			title={<Trans>Boards</Trans>}
			description={<Trans>Every board from every source. A board is one employer or one search.</Trans>}
		>
			{boards.length === 0 ? (
				<p className="card p-4 text-sm/5 text-ink-3">
					<Trans>No boards yet. Open a source's details below to add one.</Trans>
				</p>
			) : (
				<div className="grid gap-3">
					<div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_200px]">
						<Input
							aria-label={t`Search boards`}
							placeholder={t`Search boards`}
							value={query}
							onChange={(event) => setQuery(event.target.value)}
						/>
						<NativeSelect
							aria-label={t`Show`}
							value={filter}
							onChange={(event) => setFilter(event.target.value as typeof filter)}
						>
							<option value="all">{t`All boards`}</option>
							<option value="attention">{t`Needing attention`}</option>
							<option value="paused">{t`Paused`}</option>
						</NativeSelect>
					</div>
					{shown.length === 0 ? (
						<p className="text-sm/5 text-ink-3">
							<Trans>No boards match.</Trans>
						</p>
					) : (
						<ul className="grid gap-2" data-testid="all-boards">
							{shown.map((board) => (
								<BoardRow
									key={board.id}
									board={board}
									sourceLabel={board.sourceLabel}
									onHistory={() => onHistory(board.id)}
								/>
							))}
						</ul>
					)}
				</div>
			)}
		</SettingsSection>
	);
}

type EvidenceRow = { kind: string; reference: string; date: string; note: string };

const today = () => new Date().toISOString().slice(0, 10);

function TermsDialog({ source, onClose }: { source: Source; onClose: () => void }) {
	const refresh = useRefresh();
	const editable = (["unreviewed", "licence-required", "prohibited"] as const).includes(source.status as "unreviewed")
		? (source.status as "unreviewed" | "licence-required" | "prohibited")
		: "unreviewed";
	const [status, setStatus] = useState<"unreviewed" | "licence-required" | "prohibited">(editable);
	const [restrictions, setRestrictions] = useState(source.restrictions.join("\n"));
	const [evidence, setEvidence] = useState<EvidenceRow[]>(
		source.evidence.map((item) => ({ ...item, note: item.note ?? "" })),
	);
	const [attribution, setAttribution] = useState(source.attribution ?? "");
	const [note, setNote] = useState("");
	const save = useMutation({
		...orpc.discover.sources.updateTerms.mutationOptions(),
		onSuccess: async () => {
			await refresh();
			onClose();
		},
		onError: (error) => toastError(error, t`Couldn't save the terms. Try again.`),
	});
	const setRow = (index: number, patch: Partial<EvidenceRow>) =>
		setEvidence((rows) => rows.map((row, at) => (at === index ? { ...row, ...patch } : row)));
	const rowsValid = evidence.every((row) => row.reference.trim() && /^\d{4}-\d{2}-\d{2}$/.test(row.date));
	const ready = note.trim().length >= 10 && rowsValid;
	const resetToRegistry = () => {
		const registry = source.registryTerms;
		setStatus(
			registry.status === "licence-required" || registry.status === "prohibited" ? registry.status : "unreviewed",
		);
		setRestrictions(registry.restrictions.join("\n"));
		setEvidence(registry.evidence.map((item) => ({ ...item, note: item.note ?? "" })));
		setAttribution(registry.attribution ?? "");
	};
	return (
		<Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
			<DialogContent closeLabel={t`Close`} className="max-h-[85svh] overflow-y-auto sm:max-w-[640px]">
				<DialogHeader>
					<DialogTitle>
						<Trans>Edit the terms for {source.label}</Trans>
					</DialogTitle>
					<DialogDescription>
						<Trans>
							A new version is saved with your name and the time; the earlier ones stay in the history. Approval is
							separate: saving terms never approves a source.
						</Trans>
					</DialogDescription>
				</DialogHeader>
				<form
					className="grid gap-4"
					onSubmit={(event) => {
						event.preventDefault();
						if (!ready) return;
						save.mutate({
							registryId: source.id,
							status,
							restrictions: restrictions
								.split("\n")
								.map((line) => line.trim())
								.filter(Boolean),
							evidence: evidence.map((row) => ({
								kind: row.kind as "terms",
								reference: row.reference.trim(),
								date: row.date,
								note: row.note.trim() || null,
							})),
							attribution: attribution.trim() || null,
							note: note.trim(),
						});
					}}
				>
					<div className="grid gap-1.5">
						<Label htmlFor="terms-status">
							<Trans>Status</Trans>
						</Label>
						<NativeSelect
							id="terms-status"
							value={status}
							onChange={(event) => setStatus(event.target.value as typeof status)}
						>
							<option value="unreviewed">{statusText("unreviewed")}</option>
							<option value="licence-required">{statusText("licence-required")}</option>
							<option value="prohibited">{statusText("prohibited")}</option>
						</NativeSelect>
						{status === "prohibited" && (
							<p className="text-[13px]/[18px] text-warn-text">
								<Trans>A prohibited source can't be approved and stops being read at the next poll.</Trans>
							</p>
						)}
					</div>
					<div className="grid gap-1.5">
						<Label htmlFor="terms-restrictions">
							<Trans>Restrictions, one per line</Trans>
						</Label>
						<Textarea
							id="terms-restrictions"
							rows={4}
							value={restrictions}
							onChange={(event) => setRestrictions(event.target.value)}
						/>
					</div>
					<fieldset className="grid gap-2">
						<legend className="mb-1 text-sm font-medium text-ink">
							<Trans>Evidence</Trans>
						</legend>
						{evidence.map((row, index) => (
							<div
								key={index}
								className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-[160px_minmax(0,1fr)]"
							>
								<NativeSelect
									aria-label={t`Kind of evidence`}
									value={row.kind}
									onChange={(event) => setRow(index, { kind: event.target.value })}
								>
									<option value="terms">{evidenceText("terms")}</option>
									<option value="vendor-docs">{evidenceText("vendor-docs")}</option>
									<option value="licence">{evidenceText("licence")}</option>
									<option value="written-permission">{evidenceText("written-permission")}</option>
								</NativeSelect>
								<Input
									aria-label={t`Link or document`}
									placeholder={t`Link or file in docs/`}
									value={row.reference}
									onChange={(event) => setRow(index, { reference: event.target.value })}
								/>
								<Input
									aria-label={t`Date read`}
									type="date"
									value={row.date}
									onChange={(event) => setRow(index, { date: event.target.value })}
								/>
								<div className="flex gap-2">
									<Input
										aria-label={t`Note`}
										placeholder={t`What it says (optional)`}
										value={row.note}
										onChange={(event) => setRow(index, { note: event.target.value })}
									/>
									<Button
										type="button"
										variant="ghost"
										size="sm"
										onClick={() => setEvidence((rows) => rows.filter((_, at) => at !== index))}
									>
										<Trans>Remove</Trans>
									</Button>
								</div>
							</div>
						))}
						<Button
							type="button"
							variant="secondary"
							size="sm"
							className="w-fit"
							disabled={evidence.length >= 10}
							onClick={() =>
								setEvidence((rows) => [...rows, { kind: "terms", reference: "", date: today(), note: "" }])
							}
						>
							<Trans>Add evidence</Trans>
						</Button>
					</fieldset>
					<div className="grid gap-1.5">
						<Label htmlFor="terms-attribution">
							<Trans>Credit line shown with each listing</Trans>
						</Label>
						<Input
							id="terms-attribution"
							value={attribution}
							onChange={(event) => setAttribution(event.target.value)}
						/>
					</div>
					<div className="grid gap-1.5">
						<Label htmlFor="terms-note">
							<Trans>Why the terms changed</Trans>
						</Label>
						<Input
							id="terms-note"
							value={note}
							placeholder={t`e.g. re-read the terms page; commercial use now needs a licence`}
							onChange={(event) => setNote(event.target.value)}
						/>
					</div>
					<DialogFooter>
						<Button type="button" variant="ghost" onClick={resetToRegistry} disabled={save.isPending}>
							<Trans>Use the registry's text</Trans>
						</Button>
						<Button type="button" variant="ghost" onClick={onClose} disabled={save.isPending}>
							<Trans>Cancel</Trans>
						</Button>
						<Button type="submit" disabled={!ready || save.isPending}>
							<Trans>Save terms</Trans>
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

function SourceCard({ source, onHistory }: { source: Source; onHistory: (boardId: string) => void }) {
	const refresh = useRefresh();
	const [approving, setApproving] = useState(false);
	const [editingTerms, setEditingTerms] = useState(false);
	const [open, setOpen] = useState(false);
	const revoke = useMutation({
		...orpc.discover.sources.revoke.mutationOptions(),
		onSuccess: refresh,
		onError: (error) => toastError(error, t`Couldn't revoke the approval. Try again.`),
	});
	const missing = source.credentials.filter((entry) => !entry.set);
	return (
		<li className="grid gap-3 card p-4" data-testid={`source-${source.id}`}>
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="grid min-w-0 gap-1">
					<span className="text-sm font-medium [overflow-wrap:anywhere] text-ink">{source.label}</span>
					<span className="flex flex-wrap items-center gap-1.5">
						{source.approval ? (
							<Badge variant="accent">
								<Trans>Approved here</Trans>
							</Badge>
						) : (
							<Badge variant={source.status === "licence-required" ? "warn" : "neutral"}>
								{statusText(source.status)}
							</Badge>
						)}
						{source.approvable || source.status === "permitted" ? (
							<Badge variant={source.gate === "allowed" ? "accent" : source.approval ? "info" : "neutral"}>
								{gateText(source.gate)}
							</Badge>
						) : (
							blockedText(source) && <Badge variant="neutral">{blockedText(source)}</Badge>
						)}
						{missing.length > 0 && (
							<Badge variant="warn">
								<Trans>Needs settings</Trans>
							</Badge>
						)}
					</span>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					{source.approval ? (
						<Button
							variant="secondary"
							size="sm"
							disabled={revoke.isPending}
							onClick={() => {
								if (window.confirm(t`Revoke the approval for ${source.label}? Reads stop at the next poll.`))
									revoke.mutate({ registryId: source.id });
							}}
						>
							<Trans>Revoke</Trans>
						</Button>
					) : (
						source.approvable && (
							<Button size="sm" onClick={() => setApproving(true)}>
								<Trans>Approve…</Trans>
							</Button>
						)
					)}
					<Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
						{open ? <Trans>Less</Trans> : <Trans>Details</Trans>}
					</Button>
				</div>
			</div>

			{source.termsEdit?.changedSinceApproval && (
				<p role="status" className="rounded-lg bg-warn-soft px-3 py-2 text-[13px]/[18px] text-warn-text">
					<Trans>
						The terms changed after this source was approved. Re-read them, then revoke and approve again if the
						approval no longer fits.
					</Trans>
				</p>
			)}
			{source.approval && (
				<p className="text-[13px]/[18px] text-ink-3">
					<Trans>
						Approved by {source.approval.approvedByName} on {new Date(source.approval.approvedAt).toLocaleDateString()}:{" "}
						{source.approval.scope}
					</Trans>
					{source.approval.licenceReference && (
						<>
							{" "}
							<Trans>Licence: {source.approval.licenceReference}</Trans>
						</>
					)}
				</p>
			)}

			{open && (
				<div className="grid gap-3 border-t border-line pt-3 text-sm/5 text-ink-2">
					{source.termsEditable && (
						<div className="flex flex-wrap items-center justify-between gap-2">
							<span className="text-[13px]/[18px] text-ink-3">
								{source.termsEdit
									? t`Terms edited by ${source.termsEdit.editedByName} on ${new Date(source.termsEdit.editedAt).toLocaleDateString()}: ${source.termsEdit.note}`
									: t`Terms as written in the registry.`}
							</span>
							<Button size="sm" variant="secondary" onClick={() => setEditingTerms(true)}>
								<Trans>Edit terms</Trans>
							</Button>
						</div>
					)}
					{source.restrictions.length > 0 && (
						<div className="grid gap-1">
							<p className="font-medium text-ink">
								<Trans>Restrictions</Trans>
							</p>
							<ul className="grid list-disc gap-1 ps-5">
								{source.restrictions.map((restriction) => (
									<li key={restriction}>{restriction}</li>
								))}
							</ul>
						</div>
					)}
					{source.evidence.length > 0 && (
						<div className="grid gap-1">
							<p className="font-medium text-ink">
								<Trans>Evidence</Trans>
							</p>
							<ul className="grid gap-1.5">
								{source.evidence.map((item) => (
									<li key={item.reference + item.date} className="grid gap-0.5">
										<span>
											{evidenceText(item.kind)}, <Trans>read {item.date}</Trans>:{" "}
											<Reference reference={item.reference} />
										</span>
										{item.note && <span className="text-[13px]/[18px] text-ink-3">{item.note}</span>}
									</li>
								))}
							</ul>
						</div>
					)}
					{source.attribution && (
						<p>
							<Trans>Shown with each listing: “{source.attribution}”</Trans>
						</p>
					)}
					{source.termsHistory.length > 0 && (
						<div className="grid gap-1">
							<p className="font-medium text-ink">
								<Trans>Terms history</Trans>
							</p>
							<ul className="grid gap-1 text-[13px]/[18px]">
								{source.termsHistory.map((entry) => (
									<li key={entry.id}>
										{new Date(entry.editedAt).toLocaleDateString()} · {entry.editedByName}
										{entry.status ? ` · ${statusText(entry.status as Source["status"])}` : ""}: {entry.note}
									</li>
								))}
							</ul>
						</div>
					)}
					{source.credentials.length > 0 && (
						<div className="grid gap-1">
							<p className="font-medium text-ink">
								<Trans>Settings for this deployment</Trans>
							</p>
							<ul className="grid gap-1">
								{source.credentials.map((entry) => (
									<li key={entry.name} className="flex items-center gap-2">
										<span
											aria-hidden="true"
											className={cn("size-2 rounded-full", entry.set ? "bg-accent" : "bg-ink-3")}
										/>
										<code className="text-[13px]">{entry.name}</code>
										<span className="text-ink-3">{entry.set ? t`set` : t`not set`}</span>
									</li>
								))}
							</ul>
						</div>
					)}
					{source.boardAdapters.length > 0 && (
						<div className="grid gap-2">
							<p className="font-medium text-ink">
								<Trans>Boards</Trans>
							</p>
							{source.boards.length === 0 ? (
								<p className="text-ink-3">
									<Trans>No boards yet. A board is one employer or one search; add one to read anything.</Trans>
								</p>
							) : (
								<ul className="grid gap-1.5">
									{source.boards.map((board) => (
										<BoardRow key={board.id} board={board} onHistory={() => onHistory(board.id)} />
									))}
								</ul>
							)}
							<AddBoard source={source} />
						</div>
					)}
				</div>
			)}
			{approving && <ApproveDialog source={source} onClose={() => setApproving(false)} />}
			{editingTerms && <TermsDialog source={source} onClose={() => setEditingTerms(false)} />}
		</li>
	);
}

const reasonText = (reason: string) =>
	({
		"rate-limited": t`the source said too many requests`,
		unavailable: t`the source was unavailable`,
		timeout: t`the source took too long`,
		"network-error": t`the source couldn't be reached`,
		"not-json": t`the answer wasn't the expected JSON`,
		"not-xml": t`the answer wasn't the expected XML`,
		"too-large": t`the answer was too large`,
		"unrecognised-shape": t`the feed's layout changed`,
		"no-yield": t`nothing in the answer could be read`,
		"low-yield": t`most entries could not be read`,
		partial: t`not every posting was read`,
		"suspicious-drop": t`far fewer postings than before, so nothing was closed`,
	})[reason] ?? (/^http-\d+$/.test(reason) ? t`the source answered ${reason.replace("http-", "HTTP ")}` : reason);

const kilobytes = (bytes: number) => (bytes < 1024 ? t`${bytes} B` : t`${Math.round(bytes / 1024)} KB`);

function RecentReads({
	boards,
	board,
	onBoard,
}: {
	boards: (Board & { sourceLabel: string })[];
	board: string;
	onBoard: (board: string) => void;
}) {
	const [outcome, setOutcome] = useState<"" | (typeof RUN_OUTCOMES)[number]>("");
	const runs = useQuery(
		orpc.discover.sources.runs.queryOptions({
			input: { ...(board ? { sourceId: board } : {}), ...(outcome ? { outcome } : {}), limit: 100 },
		}),
	);
	return (
		<SettingsSection
			id="recent-reads"
			title={<Trans>Recent reads</Trans>}
			description={
				<Trans>The last 50 reads of each board are kept. Reasons are short codes, never the source's own text.</Trans>
			}
		>
			<div className="grid gap-3">
				<div className="grid gap-2 sm:grid-cols-2">
					<NativeSelect aria-label={t`Board`} value={board} onChange={(event) => onBoard(event.target.value)}>
						<option value="">{t`All boards`}</option>
						{boards.map((entry) => (
							<option key={entry.id} value={entry.id}>
								{entry.sourceLabel} · {entry.token}
							</option>
						))}
					</NativeSelect>
					<NativeSelect
						aria-label={t`Outcome`}
						value={outcome}
						onChange={(event) => setOutcome(event.target.value as typeof outcome)}
					>
						<option value="">{t`Every outcome`}</option>
						{RUN_OUTCOMES.map((entry) => (
							<option key={entry} value={entry}>
								{runText(entry)}
							</option>
						))}
					</NativeSelect>
				</div>
				{runs.isPending ? (
					<CareerLoading />
				) : runs.isError ? (
					<CareerLoadError onRetry={() => void runs.refetch()} />
				) : (
					<>
						<p className="text-[13px]/[18px] text-ink-3" data-testid="last-day">
							{t`Last 24 hours: ${runs.data.lastDay.total} reads · ${runs.data.lastDay.ok} fine · ${runs.data.lastDay.unchanged} unchanged · ${runs.data.lastDay.partial} partial · ${runs.data.lastDay.quarantined} not trusted · ${runs.data.lastDay.error} failed`}
						</p>
						{runs.data.runs.length === 0 ? (
							<p className="card p-4 text-sm/5 text-ink-3">
								<Trans>
									No reads recorded yet. Reads appear here once a board is approved, reading is on, and the board is
									read.
								</Trans>
							</p>
						) : (
							<ul className="grid gap-2" data-testid="run-list">
								{runs.data.runs.map((run) => (
									<li key={run.id} className="grid gap-1 card p-3 text-[13px]/[18px] text-ink-2">
										<span className="flex flex-wrap items-center gap-2">
											<Badge
												variant={
													run.outcome === "ok" || run.outcome === "unchanged"
														? "accent"
														: run.outcome === "partial"
															? "info"
															: run.outcome === "quarantined"
																? "warn"
																: "danger"
												}
											>
												{runText(run.outcome)}
											</Badge>
											<span className="font-medium text-ink">
												{run.boardLabel !== run.board ? `${run.boardLabel} · ` : ""}
												<code>{run.board}</code>
											</span>
											<span className="text-ink-3">{new Date(run.startedAt).toLocaleString()}</span>
										</span>
										<span>
											{[
												t`${run.inserted} new`,
												t`${run.updated} updated`,
												t`${run.closed} closed`,
												run.entries !== null ? t`${run.parsed ?? 0} of ${run.entries} entries read` : null,
												t`${(run.durationMs / 1000).toFixed(1)} s`,
												run.httpStatus !== null ? t`HTTP ${run.httpStatus}` : null,
												run.bytes !== null ? kilobytes(run.bytes) : null,
											]
												.filter(Boolean)
												.join(" · ")}
										</span>
										{run.reason && <span className="text-ink-3">{t`Why: ${reasonText(run.reason)}`}</span>}
									</li>
								))}
							</ul>
						)}
					</>
				)}
			</div>
		</SettingsSection>
	);
}

/** Operators only: the server refuses everyone else, and the page says so. */
export function SourcesSettings() {
	const view = useQuery({ ...orpc.discover.sources.admin.queryOptions({ input: {} }), retry: false });
	const [historyBoard, setHistoryBoard] = useState<string>("");
	const showHistory = (boardId: string) => {
		setHistoryBoard(boardId);
		requestAnimationFrame(() => document.getElementById("recent-reads")?.scrollIntoView({ block: "start" }));
	};
	if (view.isPending) return <CareerLoading />;
	if (view.isError) {
		const forbidden = (view.error as { code?: string })?.code === "FORBIDDEN";
		if (forbidden)
			return (
				<p className="card p-5 text-sm/6 text-ink-2">
					<Trans>Only an operator account can manage job sources.</Trans>
				</p>
			);
		return <CareerLoadError onRetry={() => void view.refetch()} />;
	}
	const { sources, history, fetchEnabled } = view.data;
	const boards = sources.flatMap((source) => source.boards.map((board) => ({ ...board, sourceLabel: source.label })));
	const approved = sources.filter((source) => source.approval || source.status === "permitted");
	const waiting = sources.filter((source) => source.approvable && !source.approval && source.status !== "permitted");
	const other = sources.filter((source) => !approved.includes(source) && !waiting.includes(source));
	return (
		<div className="grid gap-8">
			<SettingsSection
				title={<Trans>How reading works</Trans>}
				description={
					<Trans>
						A source is read only when three things are true: it is approved here, a reader exists for it, and reading
						is switched on for this deployment. Each source's terms and restrictions come from the registry.
					</Trans>
				}
			>
				<p className="flex items-start gap-2.5 card p-4 text-sm/5 text-ink-2" data-testid="fetch-switch">
					<span
						aria-hidden="true"
						className={cn("mt-1.5 size-2 shrink-0 rounded-full", fetchEnabled ? "bg-accent" : "bg-ink-3")}
					/>
					<span className="min-w-0">
						{fetchEnabled ? (
							<Trans>Reading is switched on for this deployment.</Trans>
						) : (
							<Trans>
								Reading is switched off for this deployment. Set{" "}
								<code className="text-[13px] [overflow-wrap:anywhere]">FLAG_ENABLE_JOB_SOURCE_FETCH=true</code> to turn
								it on.
							</Trans>
						)}
					</span>
				</p>
			</SettingsSection>

			<SettingsSection
				title={<Trans>Waiting for approval</Trans>}
				description={<Trans>Read each source's terms and restrictions before approving it.</Trans>}
			>
				<ul className="grid gap-2.5">
					{waiting.map((source) => (
						<SourceCard key={source.id} source={source} onHistory={showHistory} />
					))}
				</ul>
			</SettingsSection>

			{approved.length > 0 && (
				<SettingsSection title={<Trans>Approved</Trans>}>
					<ul className="grid gap-2.5">
						{approved.map((source) => (
							<SourceCard key={source.id} source={source} onHistory={showHistory} />
						))}
					</ul>
				</SettingsSection>
			)}

			<SettingsSection
				title={<Trans>Can't be approved here</Trans>}
				description={
					<Trans>
						Prohibited sources, sources with no reader yet, the link reader (never, by policy) and entries that need no
						approval.
					</Trans>
				}
			>
				<ul className="grid gap-2.5">
					{other.map((source) => (
						<SourceCard key={source.id} source={source} onHistory={showHistory} />
					))}
				</ul>
			</SettingsSection>

			<AllBoards boards={boards} onHistory={showHistory} />

			<RecentReads boards={boards} board={historyBoard} onBoard={setHistoryBoard} />

			{history.length > 0 && (
				<SettingsSection title={<Trans>Approval history</Trans>}>
					<ul className="grid gap-2 card p-4 text-[13px]/[18px] text-ink-2">
						{history.map((entry) => (
							<li key={entry.id}>
								<span className="font-medium text-ink">{entry.label}</span>:{" "}
								<Trans>
									approved by {entry.approvedByName} on {new Date(entry.approvedAt).toLocaleDateString()}
								</Trans>
								{entry.revokedAt && (
									<>
										{", "}
										<Trans>
											revoked {entry.revokedByName ? t`by ${entry.revokedByName} ` : ""}on{" "}
											{new Date(entry.revokedAt).toLocaleDateString()}
										</Trans>
									</>
								)}
							</li>
						))}
					</ul>
				</SettingsSection>
			)}
		</div>
	);
}
