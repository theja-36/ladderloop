import type { PortfolioData, PortfolioSection } from "@reactive-resume/schema/workspace";
import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { Checkbox } from "@reactive-resume/ui/components/checkbox";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Input } from "@reactive-resume/ui/components/input";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { SegmentedControl, SegmentedControlItem } from "@reactive-resume/ui/components/segmented-control";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { toast } from "@reactive-resume/ui/components/toast";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { cn } from "@reactive-resume/utils/style";
import { Boundary, Field } from "./parts";
import { contactDetails, portfolioHtml, safeLink, shownSections } from "./portfolio-export";
import { Doodle } from "@/components/art/doodle";
import { Page, PageBody, RootHeader } from "@/components/calm/page";
import { SectionNav } from "@/components/calm/section-nav";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { useConfirm } from "@/hooks/use-confirm";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

type Overview = Awaited<ReturnType<typeof orpc.portfolio.read.call>>;

function download(data: PortfolioData, language: string) {
	const url = URL.createObjectURL(new Blob([portfolioHtml(data, language)], { type: "text/html;charset=utf-8" }));
	const link = document.createElement("a");
	link.href = url;
	link.download = "portfolio.html";
	link.click();
	URL.revokeObjectURL(url);
}

/** Prints the same file in a frame, so the app's own chrome never lands on paper. */
function print(data: PortfolioData, language: string) {
	const frame = document.createElement("iframe");
	frame.setAttribute("aria-hidden", "true");
	// No scripts are allowed inside; same-origin only so this page can ask the frame to print.
	frame.setAttribute("sandbox", "allow-same-origin allow-modals");
	frame.className = "fixed size-0 border-0";
	frame.srcdoc = portfolioHtml(data, language);
	frame.addEventListener("load", () => {
		frame.contentWindow?.print();
		window.setTimeout(() => frame.remove(), 1000);
	});
	document.body.append(frame);
}

function Setup({ overview }: { overview: Overview }) {
	const { t } = useLingui();
	const [title, setTitle] = useState("");
	const [factIds, setFactIds] = useState<string[]>(() => overview.facts.map((fact) => fact.id).slice(0, 60));
	const [repositoryIds, setRepositoryIds] = useState<string[]>([]);
	const generate = useMutation({
		...orpc.portfolio.generate.mutationOptions(),
		onError: (error) => toastError(error, t`Couldn't build the portfolio. Try again.`),
	});
	const toggle = (set: typeof setFactIds, id: string, on: boolean) =>
		set((current) => (on ? [...current, id] : current.filter((entry) => entry !== id)));

	return (
		<form
			className="mt-5 grid max-w-2xl gap-5 rounded-2xl border-[1.5px] border-outline bg-raised p-5 shadow-card sm:p-6 dark:bg-surface"
			onSubmit={(event) => {
				event.preventDefault();
				generate.mutate({ title: title.trim(), factIds, repositoryIds });
			}}
		>
			<Field id="portfolio-name" label={<Trans>Your name, as it should appear</Trans>}>
				<Input id="portfolio-name" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
			</Field>
			<fieldset className="grid gap-2">
				<legend className="pb-1.5 t-section-title">
					<Trans>Confirmed facts to include</Trans>
				</legend>
				{overview.facts.length === 0 ? (
					<p className="text-sm text-ink-3">
						<Trans>
							You have no confirmed facts yet. You can add them in Career, or type items yourself afterwards.
						</Trans>{" "}
						<Link to="/dashboard/career/knowledge/facts" className="font-medium text-accent-text underline">
							<Trans>Add facts</Trans>
						</Link>
					</p>
				) : (
					overview.facts.slice(0, 60).map((fact) => (
						<label key={fact.id} className="flex items-start gap-2.5 text-sm/5 text-ink-2">
							<Checkbox
								checked={factIds.includes(fact.id)}
								onCheckedChange={(checked) => toggle(setFactIds, fact.id, checked === true)}
							/>
							<span className="min-w-0 [overflow-wrap:anywhere]">{fact.text}</span>
						</label>
					))
				)}
			</fieldset>
			<fieldset className="grid gap-2">
				<legend className="pb-1.5 t-section-title">
					<Trans>Projects to include</Trans>
				</legend>
				{overview.repositories.length === 0 ? (
					<p className="text-sm text-ink-3">
						<Trans>No project saved yet.</Trans>{" "}
						<Link to="/dashboard/career/evidence" className="font-medium text-accent-text underline">
							<Trans>Add a repository</Trans>
						</Link>
					</p>
				) : (
					overview.repositories.map((repository) => (
						<label key={repository.id} className="flex items-start gap-2.5 text-sm/5 text-ink-2">
							<Checkbox
								checked={repositoryIds.includes(repository.id)}
								onCheckedChange={(checked) => toggle(setRepositoryIds, repository.id, checked === true)}
							/>
							<span className="min-w-0 [overflow-wrap:anywhere]">{repository.name}</span>
						</label>
					))
				)}
			</fieldset>
			<Button type="submit" className="w-fit" disabled={!title.trim()} loading={generate.isPending}>
				<Trans>Build preview</Trans>
			</Button>
		</form>
	);
}

function Preview({ data }: { data: PortfolioData }) {
	const { t } = useLingui();
	const heading = data.template === "editorial" ? "font-display font-normal" : "font-semibold tracking-tight";
	return (
		// A sheet of paper on the desk: a sunken frame, the page lifted off it, a paperclip holding the corner.
		<div className="relative rounded-[28px] border-[1.5px] border-outline bg-sunken p-3 pt-5 sm:p-6 sm:pt-8">
			<Doodle name="paperclip" width={64} className="art-land absolute end-8 -top-5 rotate-12 max-sm:end-4" />
			<article
				aria-label={t`Portfolio preview`}
				className="mx-auto max-w-[720px] rounded-xl border-[1.5px] border-outline bg-raised px-6 py-8 [overflow-wrap:anywhere] shadow-e2 sm:px-12 sm:py-12 dark:bg-surface"
			>
				<h2 className={cn("text-[34px]/[40px] tracking-[-0.02em] text-ink", heading)}>{data.title}</h2>
				{data.headline && <p className="pt-2 text-base font-medium text-ink">{data.headline}</p>}
				{data.about && <p className="pt-2 text-sm/6 whitespace-pre-line text-ink-2">{data.about}</p>}
				{shownSections(data).map((section) => (
					<section key={section.id} className="mt-7 border-t border-line pt-5">
						<h3 className={cn("text-xl text-ink", heading)}>{section.title}</h3>
						{section.items.map((item) => {
							const link = safeLink(item.link);
							return (
								<div key={item.id} className="pt-3">
									{item.title && <h4 className="text-sm font-semibold text-ink">{item.title}</h4>}
									{item.text && <p className="text-sm/6 whitespace-pre-line text-ink-2">{item.text}</p>}
									{link && (
										<a
											href={link}
											target="_blank"
											rel="noreferrer noopener"
											className="text-sm text-accent-text underline"
										>
											{link}
										</a>
									)}
								</div>
							);
						})}
					</section>
				))}
			</article>
		</div>
	);
}

function Provenance({ item, overview }: { item: PortfolioSection["items"][number]; overview: Overview }) {
	if (item.source.kind === "repository") return <Trans>Started from your repository</Trans>;
	if (item.source.kind === "typed") return <Trans>Typed by you</Trans>;
	const fact = overview.facts.find((entry) => entry.id === item.source.id);
	if (!fact) return <Trans>Its source fact is no longer confirmed. Check it is still true.</Trans>;
	return fact.text === item.text ? <Trans>From your confirmed fact</Trans> : <Trans>Edited from your fact</Trans>;
}

function SectionEditor({
	section,
	overview,
	index,
	count,
	onChange,
	onMove,
	onRemove,
}: {
	section: PortfolioSection;
	overview: Overview;
	index: number;
	count: number;
	onChange: (next: PortfolioSection) => void;
	onMove: (by: -1 | 1) => void;
	onRemove: () => void;
}) {
	const { t } = useLingui();
	const title = section.title;
	const setItem = (id: string, patch: Partial<PortfolioSection["items"][number]>) =>
		onChange({ ...section, items: section.items.map((item) => (item.id === id ? { ...item, ...patch } : item)) });
	return (
		<li className="grid gap-3 card p-4">
			<div className="flex flex-wrap items-center gap-2">
				<Input
					value={section.title}
					maxLength={80}
					aria-label={t`Section name`}
					className="min-w-0 flex-1 basis-40 font-semibold"
					onChange={(event) => onChange({ ...section, title: event.target.value })}
				/>
				<Button
					size="icon"
					variant="ghost"
					aria-label={t`Move ${title} up`}
					disabled={index === 0}
					onClick={() => onMove(-1)}
				>
					<Icon name="arrow-up" />
				</Button>
				<Button
					size="icon"
					variant="ghost"
					aria-label={t`Move ${title} down`}
					disabled={index === count - 1}
					onClick={() => onMove(1)}
				>
					<Icon name="arrow-down" />
				</Button>
			</div>
			<label className="flex items-center gap-2 text-[13px]/[18px] text-ink-2">
				<Checkbox
					checked={section.visible}
					onCheckedChange={(checked) => onChange({ ...section, visible: checked === true })}
				/>
				{t`Show this section`}
			</label>
			<ul className="grid gap-3">
				{section.items.map((item, position) => (
					<li key={item.id} className="grid gap-2 rounded-lg border-[1.5px] border-outline bg-surface p-3">
						<Input
							value={item.title}
							maxLength={160}
							placeholder={t`Heading (optional)`}
							aria-label={t`Heading of item ${position + 1} in ${title}`}
							onChange={(event) => setItem(item.id, { title: event.target.value })}
						/>
						<Textarea
							value={item.text}
							maxLength={2000}
							aria-label={t`Text of item ${position + 1} in ${title}`}
							className="min-h-16"
							onChange={(event) => setItem(item.id, { text: event.target.value })}
						/>
						<Input
							type="url"
							value={item.link}
							placeholder={t`Link (optional)`}
							aria-label={t`Link of item ${position + 1} in ${title}`}
							onChange={(event) => setItem(item.id, { link: event.target.value })}
						/>
						<div className="flex flex-wrap items-center justify-between gap-2 text-[12px]/[16px] text-ink-3">
							<span>
								<Provenance item={item} overview={overview} />
							</span>
							<Button
								size="sm"
								variant="ghost"
								aria-label={t`Remove item ${position + 1} from ${title}`}
								onClick={() => onChange({ ...section, items: section.items.filter((entry) => entry.id !== item.id) })}
							>
								<Trans>Remove</Trans>
							</Button>
						</div>
					</li>
				))}
			</ul>
			<div className="flex flex-wrap gap-2">
				<Button
					size="sm"
					variant="secondary"
					disabled={section.items.length >= 40}
					onClick={() =>
						onChange({
							...section,
							items: [
								...section.items,
								{ id: crypto.randomUUID(), title: "", text: "", link: "", source: { kind: "typed", id: "" } },
							],
						})
					}
				>
					<Trans>Add item</Trans>
				</Button>
				<Button size="sm" variant="ghost" className="ms-auto" onClick={onRemove}>
					<Trans>Remove section</Trans>
				</Button>
			</div>
		</li>
	);
}

function Editor({ overview, saved }: { overview: Overview; saved: NonNullable<Overview["portfolio"]> }) {
	const { t, i18n } = useLingui();
	const confirmAction = useConfirm();
	const { updatedAt: _updatedAt, ...initial } = saved;
	const [data, setData] = useState<PortfolioData>(initial);
	const [view, setView] = useState<"edit" | "preview">("preview");
	const failed = (error: Error) => toastError(error, t`Couldn't save. Check each link is a full web address.`);
	const save = useMutation({
		...orpc.portfolio.save.mutationOptions(),
		onSuccess: () => toast.add({ type: "success", description: t`Saved` }),
		onError: failed,
	});
	const remove = useMutation({ ...orpc.portfolio.delete.mutationOptions(), onError: failed });
	const changed = JSON.stringify(data) !== JSON.stringify(initial);
	const personal = contactDetails(data);
	const found = personal.join(", ");
	const setSection = (index: number, next: PortfolioSection) =>
		setData((current) => ({
			...current,
			sections: current.sections.map((section, at) => (at === index ? next : section)),
		}));
	const move = (index: number, by: -1 | 1) =>
		setData((current) => {
			const sections = [...current.sections];
			const [section] = sections.splice(index, 1);
			if (section) sections.splice(index + by, 0, section);
			return { ...current, sections };
		});

	return (
		<>
			<div className="mt-5 flex flex-wrap items-center gap-2">
				<SegmentedControl
					value={view}
					onValueChange={(value) => setView(value as "edit" | "preview")}
					aria-label={t`View`}
				>
					<SegmentedControlItem value="preview">
						<Trans>Preview</Trans>
					</SegmentedControlItem>
					<SegmentedControlItem value="edit">
						<Trans>Edit</Trans>
					</SegmentedControlItem>
				</SegmentedControl>
				<div className="ms-auto flex flex-wrap gap-2">
					<Button
						variant={changed ? "primary" : "secondary"}
						disabled={!changed}
						loading={save.isPending}
						onClick={() => save.mutate(data)}
					>
						<Trans>Save</Trans>
					</Button>
					<Button variant="secondary" onClick={() => download(data, i18n.locale)}>
						<Trans>Download HTML</Trans>
					</Button>
					<Button variant="secondary" onClick={() => print(data, i18n.locale)}>
						<Trans>Print or save as PDF</Trans>
					</Button>
				</div>
			</div>
			{personal.length > 0 && (
				<p role="status" className="mt-3 rounded-lg bg-warn-soft px-3.5 py-2.5 text-[13px]/[19px] text-warn-text">
					<Trans>This includes contact details ({found}). Anyone you send the file to can read them.</Trans>
				</p>
			)}

			<div className="mt-4">
				{view === "preview" ? (
					<Preview data={data} />
				) : (
					<div className="grid max-w-2xl gap-4">
						<div className="grid gap-3 card p-4">
							<Field id="portfolio-title" label={<Trans>Name</Trans>}>
								<Input
									id="portfolio-title"
									value={data.title}
									maxLength={120}
									onChange={(event) => setData({ ...data, title: event.target.value })}
								/>
							</Field>
							<Field id="portfolio-headline" label={<Trans>Headline, in your words</Trans>}>
								<Input
									id="portfolio-headline"
									value={data.headline}
									maxLength={200}
									onChange={(event) => setData({ ...data, headline: event.target.value })}
								/>
							</Field>
							<Field id="portfolio-about" label={<Trans>Introduction, in your words</Trans>}>
								<Textarea
									id="portfolio-about"
									value={data.about}
									maxLength={3000}
									onChange={(event) => setData({ ...data, about: event.target.value })}
								/>
							</Field>
							<Field id="portfolio-template" label={<Trans>Style</Trans>}>
								<NativeSelect
									id="portfolio-template"
									value={data.template}
									onChange={(event) => setData({ ...data, template: event.target.value as PortfolioData["template"] })}
								>
									<option value="plain">{t`Plain`}</option>
									<option value="editorial">{t`Editorial`}</option>
								</NativeSelect>
							</Field>
						</div>
						<ul className="grid gap-4">
							{data.sections.map((section, index) => (
								<SectionEditor
									key={section.id}
									section={section}
									overview={overview}
									index={index}
									count={data.sections.length}
									onChange={(next) => setSection(index, next)}
									onMove={(by) => move(index, by)}
									onRemove={() =>
										setData((current) => ({
											...current,
											sections: current.sections.filter((entry) => entry.id !== section.id),
										}))
									}
								/>
							))}
						</ul>
						<Button
							variant="secondary"
							className="w-fit"
							disabled={data.sections.length >= 12}
							onClick={() =>
								setData((current) => ({
									...current,
									sections: [
										...current.sections,
										{ id: crypto.randomUUID(), title: t`New section`, visible: true, items: [] },
									],
								}))
							}
						>
							<Trans>Add section</Trans>
						</Button>
					</div>
				)}
			</div>

			<div className="mt-8 border-t border-line pt-4">
				<Button
					variant="danger-text"
					onClick={async () => {
						if (
							await confirmAction(t`Delete this portfolio?`, {
								description: t`Your facts and projects stay. Files you downloaded are not affected.`,
								confirmText: t`Delete`,
								variant: "danger",
							})
						)
							remove.mutate({});
					}}
				>
					<Trans>Delete portfolio</Trans>
				</Button>
			</div>
		</>
	);
}

export function PortfolioPage() {
	const query = useQuery(orpc.portfolio.read.queryOptions({ input: {} }));
	return (
		<Page>
			<PageBody>
				<SectionNav section="career" />
				<RootHeader
					art={<Doodle name="scissors" width={64} />}
					title={<Trans>Portfolio</Trans>}
					subtitle={<Trans>Built from facts you confirmed and words you type. Nothing is added for you.</Trans>}
				/>
				<Boundary className="mt-4">
					<Trans>
						This is private and has no web address. {appName} doesn't host it. Download the file to share it or host it
						yourself, and check it for anything private first.
					</Trans>
				</Boundary>
				{query.isPending ? (
					<div className="mt-5">
						<CareerLoading />
					</div>
				) : query.isError ? (
					<div className="mt-5">
						<CareerLoadError onRetry={() => void query.refetch()} />
					</div>
				) : query.data.portfolio ? (
					<Editor key={query.data.portfolio.updatedAt} overview={query.data} saved={query.data.portfolio} />
				) : (
					<Setup overview={query.data} />
				)}
			</PageBody>
		</Page>
	);
}
