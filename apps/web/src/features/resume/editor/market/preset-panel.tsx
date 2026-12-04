import type { ResumeData } from "@reactive-resume/schema/resume/data";
import type { MarketSectionKey } from "@reactive-resume/schema/resume/market-profile";
import { i18n } from "@lingui/core";
import { t } from "@lingui/core/macro";
import { Plural, Trans } from "@lingui/react/macro";
import { getResumeSectionTitle } from "@reactive-resume/pdf/section-title";
import { applyMarketPreset, EUROPASS_COUNTRIES } from "@reactive-resume/resume/market-preset";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { countryName } from "@reactive-resume/utils/region";
import { acceptMarketProposal } from "./market-actions";
import { whatGoes } from "./market-logic";
import { useMarketStore } from "./market-store";

type PresetPanelProps = { countries: readonly string[]; data: ResumeData; locked: boolean };

/**
 * "Make this resume fit {country}": the changes that would line the resume up with a country's habits, shown one at
 * a time. Each is accepted or skipped on its own; nothing is applied without a click, and each can be undone.
 */
export function PresetPanel({ countries, data, locked }: PresetPanelProps) {
	const run = useMarketStore((state) => state.preset);
	const setPreset = useMarketStore((state) => state.setPreset);

	const start = (country: string, europass = false) =>
		setPreset({
			country,
			index: 0,
			accepted: 0,
			skipped: 0,
			preset: applyMarketPreset(data, country, {
				europass,
				defaultSectionTitle: (key: MarketSectionKey) => getResumeSectionTitle(data, key),
			}),
		});

	if (run) return <PresetRun locked={locked} />;

	return (
		<section aria-label={t`Make this resume fit a country`} className="grid gap-2">
			{countries.map((code) => {
				const country = countryName(code, i18n.locale);
				return (
					<div key={code} className="grid gap-1.5">
						<Button
							variant="soft"
							className="h-auto min-h-9 justify-start py-2 text-start whitespace-normal"
							onClick={() => start(code)}
						>
							<Icon name="sparkle" />
							<Trans>Make this resume fit {country}</Trans>
						</Button>
						{EUROPASS_COUNTRIES.has(code) && (
							<Button
								variant="ghost"
								className="h-auto min-h-9 justify-start py-2 text-start whitespace-normal"
								onClick={() => start(code, true)}
							>
								<Trans>Use the Europass CV headings for {country}</Trans>
							</Button>
						)}
					</div>
				);
			})}
			<p className="t-small text-ink-3">
				<Trans>You'll see each change before it happens and can say yes or no to every one.</Trans>
			</p>
		</section>
	);
}

function PresetRun({ locked }: { locked: boolean }) {
	const run = useMarketStore((state) => state.preset);
	const setPreset = useMarketStore((state) => state.setPreset);
	if (!run) return null;

	const { preset, index } = run;
	const country = countryName(run.country, i18n.locale);
	const total = preset.proposals.length;
	const current = preset.proposals[index];
	const finished = current === undefined;
	const goes = current ? whatGoes(current) : null;

	const next = (accepted: boolean) =>
		setPreset({
			...run,
			index: index + 1,
			accepted: run.accepted + (accepted ? 1 : 0),
			skipped: run.skipped + (accepted ? 0 : 1),
		});

	return (
		<section
			aria-label={t`Make this resume fit ${country}`}
			className="grid gap-3 rounded-xl border-[1.5px] border-outline bg-raised p-3.5"
		>
			<header className="flex items-start justify-between gap-2">
				<h3 className="t-row-title">
					<Trans>Making this fit {country}</Trans>
				</h3>
				<Button size="sm" variant="ghost" onClick={() => setPreset(null)}>
					{finished ? <Trans>Close</Trans> : <Trans>Stop</Trans>}
				</Button>
			</header>

			{current ? (
				<div className="grid gap-2" aria-live="polite">
					<p className="t-caption text-ink-3">
						<Trans>
							Change {i18n.number(index + 1)} of {i18n.number(total)}
						</Trans>
					</p>
					<p className="t-row-title">{current.label}</p>
					<p className="t-small text-ink-3">{current.why}</p>
					{goes !== null && (
						<p className="t-small text-ink-2">
							<Trans>This comes off your resume:</Trans>{" "}
							<q className="rounded-xs bg-danger-soft px-1 text-danger-text">{goes}</q>
						</p>
					)}
					<div className="flex flex-wrap gap-1.5 [&_button]:max-sm:h-10 [&_button]:max-sm:px-3.5 [&_button]:max-sm:text-sm">
						<Button
							size="sm"
							variant={current.removesContent ? "secondary" : "primary"}
							disabled={locked}
							onClick={() => next(acceptMarketProposal(current))}
						>
							{current.removesContent ? <Trans>Take this off (you can undo)</Trans> : <Trans>Accept</Trans>}
						</Button>
						<Button size="sm" variant="ghost" onClick={() => next(false)}>
							<Trans>Skip</Trans>
						</Button>
					</div>
				</div>
			) : (
				<div className="grid gap-1" role="status">
					<p className="t-row-title">
						{total === 0 ? (
							<Trans>Nothing to change.</Trans>
						) : (
							<Trans>
								Done: {i18n.number(run.accepted)} accepted, {i18n.number(run.skipped)} skipped.
							</Trans>
						)}
					</p>
					{total > 0 && (
						<p className="t-small text-ink-3">
							<Trans>Anything you accepted is in the list below, each with Undo.</Trans>
						</p>
					)}
				</div>
			)}

			{preset.alreadyMatching.length > 0 && (
				<div className="grid gap-1">
					<p className="t-caption font-semibold text-ink-2">
						<Plural value={preset.alreadyMatching.length} one="Already matching (#)" other="Already matching (#)" />
					</p>
					<ul className="grid gap-0.5 t-small text-ink-3">
						{preset.alreadyMatching.map((line) => (
							<li key={line} className="flex items-start gap-1.5">
								<Icon name="check" size={14} className="mt-1 shrink-0" />
								{line}
							</li>
						))}
					</ul>
				</div>
			)}
			{preset.notes.length > 0 && (
				<div className="grid gap-1">
					<p className="t-caption font-semibold text-ink-2">
						<Trans>Left alone on purpose</Trans>
					</p>
					<ul className="grid gap-0.5 t-small text-ink-3">
						{preset.notes.map((line) => (
							<li key={line}>{line}</li>
						))}
					</ul>
				</div>
			)}
		</section>
	);
}
