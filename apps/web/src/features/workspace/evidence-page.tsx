import type { EvidenceRepository } from "@reactive-resume/schema/workspace";
import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { EmptyState } from "@reactive-resume/ui/components/empty-state";
import { Input } from "@reactive-resume/ui/components/input";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { toast } from "@reactive-resume/ui/components/toast";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { formatList } from "@reactive-resume/utils/locale";
import { instantDate } from "./format";
import { Boundary, Field } from "./parts";
import {
	MAX_PROJECT_FILE_BYTES,
	PROJECT_FILE_ACCEPT,
	projectSummary,
	readProjectFiles,
	type ProjectFields,
} from "./project-files";
import { Doodle } from "@/components/art/doodle";
import { Page, PageBody, RootHeader } from "@/components/calm/page";
import { SectionHeading } from "@/components/calm/section-heading";
import { SectionNav } from "@/components/calm/section-nav";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { useConfirm } from "@/hooks/use-confirm";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

const list = (value: string) =>
	value
		.split(",")
		.map((entry) => entry.trim())
		.filter(Boolean);

/** A fact is the person's own sentence. The repository never writes it for them. */
function OwnFact({ repository }: { repository: EvidenceRepository }) {
	const { t } = useLingui();
	const [text, setText] = useState("");
	const save = useMutation({
		...orpc.career.saveFact.mutationOptions(),
		onSuccess: () => {
			setText("");
			toast.add({ type: "success", description: t`Added to your facts` });
		},
		onError: (error) => toastError(error, t`Couldn't add that fact. Try again.`),
	});
	const name = repository.name;
	return (
		<form
			className="grid gap-2 border-t border-line pt-3"
			onSubmit={(event) => {
				event.preventDefault();
				const value = text.trim();
				if (value.length < 4) return;
				save.mutate({
					applicationId: null,
					text: value,
					category: "accomplishment",
					source: { kind: "repository", id: repository.id, quote: value },
				});
			}}
		>
			<Field
				id={`fact-${repository.id}`}
				label={<Trans>What did you do on this? Write it yourself.</Trans>}
				hint={<Trans>Saved to your facts, where resume edits can use it. Only claim what you did.</Trans>}
			>
				<Textarea
					id={`fact-${repository.id}`}
					aria-describedby={`fact-${repository.id}-hint`}
					value={text}
					maxLength={2000}
					className="min-h-16"
					onChange={(event) => setText(event.target.value)}
				/>
			</Field>
			<Button
				type="submit"
				size="sm"
				variant="secondary"
				className="w-fit"
				disabled={text.trim().length < 4}
				loading={save.isPending}
				aria-label={t`Add to facts from ${name}`}
			>
				<Trans>Add to facts</Trans>
			</Button>
		</form>
	);
}

function Repository({ repository, onEdit }: { repository: EvidenceRepository; onEdit: () => void }) {
	const { t, i18n } = useLingui();
	const confirmAction = useConfirm();
	const remove = useMutation({
		...orpc.evidence.delete.mutationOptions(),
		onError: (error) => toastError(error, t`Couldn't delete this. Try again.`),
	});
	const from = { language: t`listed language`, topic: t`listed topic`, readme: t`README` };
	const name = repository.name;
	return (
		<li className="grid content-start gap-3 card p-4">
			<div className="grid gap-1">
				<h3 className="t-heading [overflow-wrap:anywhere] text-ink">
					<a href={repository.url} target="_blank" rel="noreferrer noopener" className="hover:underline">
						{repository.name}
					</a>
				</h3>
				{repository.description && (
					<p className="text-sm/6 [overflow-wrap:anywhere] text-ink-2">{repository.description}</p>
				)}
				<p className="text-[12px]/[16px] text-ink-3">
					{repository.source === "github-api" && repository.readAt ? (
						<Trans>Read from GitHub {instantDate(repository.readAt, i18n.locale)}</Trans>
					) : repository.source === "files" ? (
						<Trans>From files you chose {instantDate(repository.updatedAt, i18n.locale)}</Trans>
					) : (
						<Trans>Typed by you {instantDate(repository.updatedAt, i18n.locale)}</Trans>
					)}
				</p>
			</div>
			{repository.skills.length === 0 ? (
				<p className="text-[13px]/[18px] text-ink-3">
					<Trans>Nothing here names a language, topic or one of your skills yet.</Trans>
				</p>
			) : (
				<ul className="grid gap-1.5" aria-label={t`Skills the words of ${name} support`}>
					{repository.skills.map((entry) => (
						<li key={entry.skill} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
							<Badge variant="accent">{entry.skill}</Badge>
							<span className="min-w-0 text-[12px]/[18px] [overflow-wrap:anywhere] text-ink-3">
								{from[entry.from]}
								{entry.from === "readme" && `: “${entry.quote}”`}
							</span>
						</li>
					))}
				</ul>
			)}
			<Summary repository={repository} />
			<OwnFact repository={repository} />
			<div className="flex gap-2">
				<Button size="sm" variant="ghost" aria-label={t`Edit details of ${name}`} onClick={onEdit}>
					<Trans>Edit details</Trans>
				</Button>
				<Button
					size="sm"
					variant="ghost"
					className="ms-auto"
					aria-label={t`Delete ${name}`}
					onClick={async () => {
						if (
							await confirmAction(t`Delete ${name}?`, {
								description: t`Facts you wrote stay in your facts.`,
								confirmText: t`Delete`,
								variant: "danger",
							})
						)
							remove.mutate({ id: repository.id });
					}}
				>
					<Trans>Delete</Trans>
				</Button>
			</div>
		</li>
	);
}

const EMPTY = {
	url: "",
	description: "",
	languages: "",
	topics: "",
	readme: "",
	source: "typed" as "typed" | "files",
};

/** Reads chosen files in the browser and fills the form. Nothing leaves the device until the person saves. */
function FromFiles({ onRead }: { onRead: (fields: ProjectFields) => void }) {
	const { t, i18n } = useLingui();
	const [note, setNote] = useState("");
	const read = async (chosen: File[]) => {
		const files = await Promise.all(
			chosen
				.filter((file) => file.size <= MAX_PROJECT_FILE_BYTES)
				.map(async (file) => ({ name: file.name, text: await file.text() })),
		);
		const result = readProjectFiles(files);
		if (result.used.length === 0) {
			setNote(t`None of those files was one we read, or they were too large.`);
			return;
		}
		onRead(result.fields);
		const names = formatList(i18n.locale, result.used);
		setNote(t`Filled from ${names}. Check each field before you save.`);
	};
	return (
		<div className="grid gap-1">
			<label htmlFor="repo-files" className="text-[13px]/[18px] font-medium text-ink-2">
				<Trans>Or fill from your project's files</Trans>
			</label>
			<input
				id="repo-files"
				type="file"
				multiple
				accept={PROJECT_FILE_ACCEPT}
				aria-describedby="repo-files-hint"
				className="text-sm text-ink-2 file:me-3 file:rounded-md file:border file:border-line file:bg-raised file:px-3 file:py-1.5 file:text-ink"
				onChange={(event) => {
					const chosen = [...(event.target.files ?? [])];
					event.target.value = "";
					if (chosen.length) void read(chosen);
				}}
			/>
			<p id="repo-files-hint" className="text-[12px]/[16px] text-ink-3">
				<Trans>
					README, package.json, requirements.txt, pyproject.toml, Cargo.toml or go.mod. Read on this device and not run.
				</Trans>
			</p>
			<p role="status" className="text-[13px]/[18px] text-ink-2">
				{note}
			</p>
		</div>
	);
}

function Summary({ repository }: { repository: EvidenceRepository }) {
	const { t } = useLingui();
	const name = repository.name;
	const summary = projectSummary(repository, { uses: t`It uses`, covers: t`Topics:` });
	return (
		<details className="rounded-xl border-[1.5px] border-outline">
			<summary
				className="cursor-pointer px-3 py-2 text-[13px]/[18px] font-medium text-accent-text"
				aria-label={t`Project summary of ${name}`}
			>
				<Trans>Project summary</Trans>
			</summary>
			<div className="grid gap-2 border-t border-line p-3">
				<p className="text-sm/6 [overflow-wrap:anywhere] text-ink-2">{summary}</p>
				<p className="text-[12px]/[16px] text-ink-3">
					<Trans>Made only from the details saved here. It doesn't say what you did.</Trans>
				</p>
				<Button
					size="sm"
					variant="secondary"
					className="w-fit"
					aria-label={t`Copy the summary of ${name}`}
					onClick={() =>
						void navigator.clipboard.writeText(summary).then(
							() => toast.add({ type: "success", description: t`Copied` }),
							() => toast.add({ type: "error", description: t`Couldn't copy. Select the text and copy it.` }),
						)
					}
				>
					<Trans>Copy</Trans>
				</Button>
			</div>
		</details>
	);
}

export function EvidencePage() {
	const { t } = useLingui();
	const query = useQuery(orpc.evidence.overview.queryOptions({ input: {} }));
	const [form, setForm] = useState(EMPTY);
	const failed = (error: Error) =>
		toastError(error, t`Couldn't save. Use the address of one repository, like https://github.com/name/project.`);
	const save = useMutation({
		...orpc.evidence.save.mutationOptions(),
		onSuccess: () => setForm(EMPTY),
		onError: failed,
	});
	const read = useMutation({
		...orpc.evidence.read.mutationOptions(),
		onSuccess: () => setForm(EMPTY),
		onError: (error) => toastError(error, t`GitHub couldn't be read. Type the details instead.`),
	});
	const edit = (repository: EvidenceRepository) => {
		setForm({
			url: repository.url,
			description: repository.description,
			languages: repository.languages.join(", "),
			topics: repository.topics.join(", "),
			readme: repository.readme,
			source: repository.source === "files" ? "files" : "typed",
		});
		document.getElementById("repo-url")?.focus();
	};

	return (
		<Page>
			<PageBody>
				<SectionNav section="career" />
				<RootHeader
					art={<Doodle name="magnifier" width={64} />}
					title={<Trans>Project evidence</Trans>}
					subtitle={<Trans>Point to work you can show, and see which skills its own words support.</Trans>}
				/>
				<Boundary className="mt-4">
					<Trans>
						A repository shows that a project uses something. It doesn't show who wrote it, how well, or that anyone
						employed you. {appName} never turns it into experience.
					</Trans>
				</Boundary>

				<form
					className="mt-5 grid gap-3 card p-4"
					aria-label={t`Add a repository`}
					onSubmit={(event) => {
						event.preventDefault();
						save.mutate({
							url: form.url.trim(),
							description: form.description,
							languages: list(form.languages),
							topics: list(form.topics),
							readme: form.readme,
							source: form.source,
						});
					}}
				>
					<Field id="repo-url" label={<Trans>Repository address</Trans>}>
						<Input
							id="repo-url"
							type="url"
							required
							placeholder="https://github.com/name/project"
							value={form.url}
							onChange={(event) => setForm({ ...form, url: event.target.value })}
						/>
					</Field>
					<FromFiles
						onRead={(fields) =>
							setForm((current) => ({
								...current,
								description: fields.description || current.description,
								languages: fields.languages.join(", ") || current.languages,
								topics: fields.topics.join(", ") || current.topics,
								readme: fields.readme || current.readme,
								source: "files",
							}))
						}
					/>
					<Field id="repo-description" label={<Trans>Short description</Trans>}>
						<Input
							id="repo-description"
							maxLength={500}
							value={form.description}
							onChange={(event) => setForm({ ...form, description: event.target.value })}
						/>
					</Field>
					<div className="grid gap-3 sm:grid-cols-2">
						<Field id="repo-languages" label={<Trans>Languages, separated by commas</Trans>}>
							<Input
								id="repo-languages"
								value={form.languages}
								onChange={(event) => setForm({ ...form, languages: event.target.value })}
							/>
						</Field>
						<Field id="repo-topics" label={<Trans>Topics, separated by commas</Trans>}>
							<Input
								id="repo-topics"
								value={form.topics}
								onChange={(event) => setForm({ ...form, topics: event.target.value })}
							/>
						</Field>
					</div>
					<Field id="repo-readme" label={<Trans>README text (optional)</Trans>}>
						<Textarea
							id="repo-readme"
							maxLength={8000}
							className="max-h-64"
							value={form.readme}
							onChange={(event) => setForm({ ...form, readme: event.target.value })}
						/>
					</Field>
					<div className="flex flex-wrap items-center gap-2">
						<Button type="submit" loading={save.isPending} disabled={!form.url.trim()}>
							{form.source === "files" ? <Trans>Save these details</Trans> : <Trans>Save what I typed</Trans>}
						</Button>
						{query.data?.readerAvailable && (
							<Button
								variant="secondary"
								loading={read.isPending}
								disabled={!form.url.trim()}
								onClick={() => read.mutate({ url: form.url.trim() })}
							>
								<Trans>Read it from GitHub</Trans>
							</Button>
						)}
						<p className="text-[12px]/[16px] text-ink-3">
							{query.data?.readerAvailable ? (
								<Trans>Reading asks GitHub for this public repository only, when you press the button.</Trans>
							) : (
								<Trans>Reading from GitHub is switched off on this server, so type the details.</Trans>
							)}
						</p>
					</div>
				</form>

				<SectionHeading>
					<Trans>Your projects</Trans>
				</SectionHeading>
				{query.isPending ? (
					<CareerLoading />
				) : query.isError ? (
					<CareerLoadError onRetry={() => void query.refetch()} />
				) : query.data.repositories.length === 0 ? (
					<EmptyState variant="compact" title={<Trans>No project saved yet.</Trans>} />
				) : (
					<ul data-stagger className="grid gap-4 lg:grid-cols-2">
						{query.data.repositories.map((repository) => (
							<Repository key={repository.id} repository={repository} onEdit={() => edit(repository)} />
						))}
					</ul>
				)}
				<p className="pt-6 text-sm text-ink-3">
					<Link to="/dashboard/career/portfolio" className="font-medium text-accent-text underline">
						<Trans>Use these in your portfolio</Trans>
					</Link>
				</p>
			</PageBody>
		</Page>
	);
}
