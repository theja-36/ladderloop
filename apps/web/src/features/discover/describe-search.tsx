import type { RouterOutput } from "@/libs/orpc/client";
import type { ListingQuery } from "@reactive-resume/schema/listings";
import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { Input } from "@reactive-resume/ui/components/input";
import { describeQuery } from "./format";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

type Understanding = RouterOutput["discover"]["understand"];

/**
 * A sentence becomes filters the person reads first. Nothing changes until "Use these filters", and the filters it
 * replaced can be brought back.
 */
export function DescribeSearch({ query, onApply }: { query: ListingQuery; onApply: (next: ListingQuery) => void }) {
	const { t, i18n } = useLingui();
	const [open, setOpen] = useState(false);
	const [text, setText] = useState("");
	const [previous, setPrevious] = useState<ListingQuery | null>(null);
	const understand = useMutation({
		...orpc.discover.understand.mutationOptions(),
		onError: (error) => toastError(error, t`Couldn't read that. Use the filters instead.`),
	});
	const result = understand.data;

	if (!open)
		return (
			<div className="flex flex-wrap items-center gap-3">
				<Button variant="link" className="text-[13px]" onClick={() => setOpen(true)}>
					<Trans>Describe what you want instead</Trans>
				</Button>
				{previous && (
					<Button
						variant="link"
						className="text-[13px]"
						onClick={() => {
							onApply(previous);
							setPrevious(null);
						}}
					>
						<Trans>Undo: bring back my earlier filters</Trans>
					</Button>
				)}
			</div>
		);

	const close = () => {
		setOpen(false);
		understand.reset();
	};
	return (
		<div className="grid max-w-xl gap-2 rounded-lg border-[1.5px] border-outline bg-surface p-3">
			<form
				className="flex flex-wrap gap-2"
				onSubmit={(event) => {
					event.preventDefault();
					if (text.trim()) understand.mutate({ text: text.trim() });
				}}
			>
				<Input
					aria-label={t`Describe what you want`}
					className="min-w-48 flex-1"
					placeholder={t`Remote data internships in London`}
					value={text}
					maxLength={500}
					autoFocus
					onChange={(event) => {
						setText(event.target.value);
						understand.reset();
					}}
				/>
				<Button type="submit" variant="secondary" disabled={!text.trim() || understand.isPending}>
					<Trans>Read filters</Trans>
				</Button>
				<Button type="button" variant="ghost" onClick={close}>
					<Trans>Close</Trans>
				</Button>
			</form>
			<div aria-live="polite" className="grid gap-2">
				{result && <ReadFilters result={result} locale={i18n.locale} />}
				{result && Object.keys(result.query).length > 0 && (
					<div>
						<Button
							onClick={() => {
								setPrevious(query);
								onApply(result.query);
								close();
							}}
						>
							<Trans>Use these filters</Trans>
						</Button>
					</div>
				)}
			</div>
		</div>
	);
}

function ReadFilters({ result, locale }: { result: Understanding; locale: string }) {
	const parts = describeQuery(result.query, locale);
	return (
		<>
			{parts.length > 0 ? (
				<ul className="grid gap-0.5 text-sm/5 text-ink">
					{parts.map((part) => (
						<li key={part}>{part}</li>
					))}
				</ul>
			) : (
				<p className="text-sm/5 text-ink-2">
					<Trans>No filters could be read from that. Try naming a role, a place or a kind of work.</Trans>
				</p>
			)}
			<p className="text-[13px]/[18px] text-ink-3">
				{result.engine === "local-model" ? (
					<Trans>Read by this server's local model. Check each line before using it.</Trans>
				) : result.localState === "failed" ? (
					<Trans>The local model didn't give a usable answer, so simple word rules were used.</Trans>
				) : (
					<Trans>Read by simple word rules, not a model. Check each line before using it.</Trans>
				)}
			</p>
		</>
	);
}
