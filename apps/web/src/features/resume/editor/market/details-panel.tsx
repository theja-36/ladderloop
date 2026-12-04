import type { DetailPrompt } from "@reactive-resume/resume/market-details";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { i18n } from "@lingui/core";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useMemo } from "react";
import { getResumeSectionTitle } from "@reactive-resume/pdf/section-title";
import { marketDetailPrompts } from "@reactive-resume/resume/market-details";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Input } from "@reactive-resume/ui/components/input";
import { countryName } from "@reactive-resume/utils/region";
import { applyTypedEdit, useOpenInWrite } from "./market-actions";
import { addContactLine, detailDestination } from "./market-logic";
import { useMarketStore } from "./market-store";

type DetailsPanelProps = {
	countries: readonly string[];
	residence: string | null;
	data: ResumeData;
	locked: boolean;
};

/**
 * "Worth stating here": things some readers in a country like to see, as optional questions. Every field starts empty
 * and nothing is added unless the person types it and presses the button. Nothing is worked out from where they are
 * from, where they live or where they are applying.
 */
export function DetailsPanel({ countries, residence, data, locked }: DetailsPanelProps) {
	const prompts = useMemo(
		() => marketDetailPrompts({ targetCountries: countries, residenceCountry: residence, resume: data }),
		[countries, residence, data],
	);

	return (
		<section aria-label={t`Worth stating here`} className="grid gap-2">
			<h3 className="t-row-title">
				<Trans>Worth stating here</Trans>
			</h3>
			<p className="t-small text-ink-3">
				<Trans>
					Some readers like to see these. All of it is optional: leave a question blank if you're unsure or it doesn't
					apply, and write only what is true. Nothing is filled in for you.
				</Trans>
			</p>
			{prompts.length === 0 ? (
				<p className="t-small text-ink-3">
					<Trans>There's nothing to suggest for these countries yet.</Trans>
				</p>
			) : (
				<ul className="grid">
					{prompts.map((prompt) => (
						<DetailItem key={prompt.id} prompt={prompt} data={data} locked={locked} />
					))}
				</ul>
			)}
		</section>
	);
}

function DetailItem({ prompt, data, locked }: { prompt: DetailPrompt; data: ResumeData; locked: boolean }) {
	const answer = useMarketStore((state) => state.answers[prompt.id] ?? "");
	const setAnswer = useMarketStore((state) => state.setAnswer);
	const openInWrite = useOpenInWrite();
	const destination = detailDestination(prompt);
	const country = countryName(prompt.market, i18n.locale);
	const inputId = `market-detail-${prompt.id}`;
	const edit = destination.kind === "contact-line" ? addContactLine(answer) : null;
	const section = destination.kind === "write" ? destination.section : "";
	const sectionName = section === "basics" ? t`Basics` : section ? getResumeSectionTitle(data, section) : "";

	return (
		<li data-market-detail={prompt.id} className="grid gap-2 border-b border-line py-3.5">
			<div className="flex flex-wrap items-center gap-1.5">
				<Badge>{country}</Badge>
				<Badge variant="outline">
					<Trans>Optional</Trans>
				</Badge>
				{prompt.alreadyOnResume && (
					<Badge variant="accent">
						<Icon name="check" size={12} />
						<Trans>Already on your resume</Trans>
					</Badge>
				)}
			</div>
			<label
				htmlFor={destination.kind === "contact-line" ? inputId : undefined}
				className="t-small font-medium text-ink"
			>
				{prompt.question}
			</label>
			<p className="t-small text-ink-3">{prompt.guidance}</p>
			{prompt.template && (
				<p className="t-small text-ink-3">
					<Trans>One way to word it, with the brackets for you to fill:</Trans> <code>{prompt.template}</code>
				</p>
			)}
			{destination.kind === "contact-line" ? (
				<div className="flex gap-1.5">
					<Input
						id={inputId}
						value={answer}
						autoComplete="off"
						onChange={(event) => setAnswer(prompt.id, event.target.value)}
						className="min-w-0 flex-1"
					/>
					<Button
						size="sm"
						variant="secondary"
						disabled={locked || !edit}
						onClick={() => {
							if (!edit) return;
							if (applyTypedEdit(edit, t`Added to your contact line.`)) setAnswer(prompt.id, "");
						}}
					>
						<Trans>Add to contact line</Trans>
					</Button>
				</div>
			) : (
				<div>
					<Button size="sm" variant="secondary" onClick={() => openInWrite(section)}>
						<Trans>Open {sectionName} in Write</Trans>
					</Button>
				</div>
			)}
		</li>
	);
}
