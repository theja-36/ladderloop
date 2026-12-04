import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { Input } from "@reactive-resume/ui/components/input";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { toast } from "@reactive-resume/ui/components/toast";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { formatList, isRTL } from "@reactive-resume/utils/locale";
import { lostInTranslation, protectedTerms, translationRows } from "./translation-review-model";
import { getSectionName } from "@/features/resume/editor/check/issues";
import { describeEntry } from "@/features/resume/editor/write/model";
import { toastError } from "@/libs/error-message";
import { client } from "@/libs/orpc/client";

type TranslationReviewProps = { sourceId: string; copyId: string; onDone: () => void };

/** The original beside the language copy, line by line, saved into the copy only. No model and no outside service. */
export function TranslationReview({ sourceId, copyId, onDone }: TranslationReviewProps) {
	const documents = useQuery({
		queryKey: ["translation-review", sourceId, copyId],
		queryFn: async () => {
			const [source, copy] = await Promise.all([
				client.resume.getById({ id: sourceId }),
				client.resume.getById({ id: copyId }),
			]);
			return { source, copy };
		},
		staleTime: Number.POSITIVE_INFINITY,
		gcTime: 0,
	});

	if (documents.isError)
		return (
			<p role="alert" className="text-sm text-danger-text">
				<Trans>Couldn't open both resumes. The copy is saved; close this and open it from Documents.</Trans>
			</p>
		);
	if (!documents.data)
		return (
			<p role="status" className="text-sm text-ink-2">
				<Trans>Loading…</Trans>
			</p>
		);
	return <Review {...documents.data} onDone={onDone} />;
}

type Loaded = { id: string; data: ResumeData; updatedAt: Date };

function Review({ source, copy, onDone }: { source: Loaded; copy: Loaded; onDone: () => void }) {
	const id = useId();
	const [rows] = useState(() =>
		translationRows(
			source.data,
			copy.data,
			{
				summary: getSectionName(source.data, "summary"),
				sectionTitle: (sectionId) => getSectionName(source.data, sectionId),
				entryTitle: (type, entry) => describeEntry(type as never, entry as never).title,
				bullet: (n) => t`bullet ${n}`,
				paragraph: (n) => t`paragraph ${n}`,
			},
			{ headline: t`Headline`, position: t`Job title`, degree: t`Degree`, area: t`Field of study` },
		),
	);
	const [values, setValues] = useState<Record<string, string>>(() =>
		Object.fromEntries(rows.map((row) => [row.key, row.target])),
	);
	const [glossary, setGlossary] = useState("");
	const terms = [
		...protectedTerms(source.data),
		...glossary
			.split(",")
			.map((term) => term.trim())
			.filter(Boolean),
	];
	const locale = copy.data.metadata.page.locale;
	const direction = isRTL(locale) ? "rtl" : "ltr";
	const save = useMutation({
		mutationFn: async () => {
			const data = structuredClone(copy.data);
			const skipped: string[] = [];
			for (const row of rows) {
				const value = values[row.key]?.trim();
				if (value && value !== row.target && !row.write(data, value)) skipped.push(row.label);
			}
			await client.resume.update({ id: copy.id, data, expectedUpdatedAt: copy.updatedAt });
			return skipped;
		},
		onSuccess: (skipped) => {
			const lines = formatList(document.documentElement.lang || "en", skipped);
			toast.add(
				skipped.length > 0
					? { type: "warning", description: t`Saved, except these repeated lines. Change them in the editor: ${lines}` }
					: { type: "success", description: t`Saved to the language copy.` },
			);
			onDone();
		},
		onError: (error) => toastError(error, t`Couldn't save the translation. Try again.`),
	});
	const flagged = rows.filter((row) => lostInTranslation(row.source, values[row.key] ?? "", terms).length > 0).length;
	const untouched = rows.filter((row) => (values[row.key] ?? "") === row.source).length;

	return (
		<div className="grid gap-3">
			<p className="text-[13px]/[19px] text-ink-2">
				<Trans>
					Write each line in the new language. {appName} checks that names, employers, technologies and numbers still
					appear. It doesn't check the translation itself: have someone who knows the language read it.
				</Trans>
			</p>
			<div className="grid gap-1">
				<label htmlFor={`${id}-glossary`} className="text-[13px]/[18px] font-medium text-ink-2">
					<Trans>Other words to keep unchanged, separated by commas</Trans>
				</label>
				<Input id={`${id}-glossary`} value={glossary} onChange={(event) => setGlossary(event.target.value)} />
			</div>
			<ol className="grid gap-4">
				{rows.map((row) => {
					const value = values[row.key] ?? "";
					const lost = lostInTranslation(row.source, value, terms);
					const list = formatList(document.documentElement.lang || "en", lost);
					const field = {
						id: `${id}-${row.key}`,
						value,
						lang: locale,
						dir: direction,
						"aria-describedby": `${id}-${row.key}-source`,
					};
					return (
						<li key={row.key} className="grid gap-1">
							<label htmlFor={`${id}-${row.key}`} className="text-[13px]/[18px] font-medium text-ink-2">
								{row.label}
							</label>
							<p
								id={`${id}-${row.key}-source`}
								dir="auto"
								className="text-[13px]/[19px] [overflow-wrap:anywhere] text-ink-3"
							>
								{row.source}
							</p>
							{row.multiline ? (
								<Textarea
									{...field}
									className="min-h-16"
									onChange={(event) => setValues({ ...values, [row.key]: event.target.value })}
								/>
							) : (
								<Input {...field} onChange={(event) => setValues({ ...values, [row.key]: event.target.value })} />
							)}
							{lost.length > 0 && (
								<p className="text-xs/4 text-warn-text">
									<Trans>Not in your translation: {list}</Trans>
								</p>
							)}
						</li>
					);
				})}
			</ol>
			<p role="status" className="text-[13px]/[18px] text-ink-2">
				<Trans>
					{flagged} lines to check · {untouched} still the same as the original
				</Trans>
			</p>
			<div className="flex flex-wrap justify-end gap-2">
				<Button variant="ghost" disabled={save.isPending} onClick={onDone}>
					<Trans>Close without saving</Trans>
				</Button>
				<Button loading={save.isPending} onClick={() => save.mutate()}>
					<Trans>Save to the copy</Trans>
				</Button>
			</div>
		</div>
	);
}
