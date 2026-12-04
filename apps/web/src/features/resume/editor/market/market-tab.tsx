import type { MarketState } from "./use-market";
import type { MarketFinding, MarketFindingSeverity } from "@reactive-resume/resume/market-check";
import type { MarketProposal } from "@reactive-resume/resume/market-proposal";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { i18n } from "@lingui/core";
import { t } from "@lingui/core/macro";
import { Plural, Trans } from "@lingui/react/macro";
import { getResumeSectionTitle } from "@reactive-resume/pdf/section-title";
import { revertMarketProposal } from "@reactive-resume/resume/market-proposal";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Input } from "@reactive-resume/ui/components/input";
import { Spinner } from "@reactive-resume/ui/components/spinner";
import { countryName } from "@reactive-resume/utils/region";
import { cn } from "@reactive-resume/utils/style";
import { CountryPicker } from "./country-picker";
import { DetailsPanel } from "./details-panel";
import { acceptMarketProposal, applyTypedEdit, undoMarketProposal, useOpenInWrite } from "./market-actions";
import { answerEdit, answerTargetOf, conflictingFindings, groupBySeverity, whatGoes } from "./market-logic";
import { useMarketStore } from "./market-store";
import { PresetPanel } from "./preset-panel";
import { useIsResumeLocked, useResumeStore } from "@/features/resume/builder/draft";

const placeOf = (code: string) => countryName(code, i18n.locale);
export const placesOf = (codes: readonly string[]) => codes.map(placeOf).join(", ");

type MarketTabProps = { market: MarketState; data: ResumeData };

/**
 * Check → Market: what a recruiter in each chosen country usually expects to see, as suggestions. Conventions, not
 * rules and not promises: nothing changes until the person accepts it, and each accepted change can be undone.
 */
export function MarketTab({ market, data }: MarketTabProps) {
	const locked = useIsResumeLocked();
	const countries = useMarketStore((state) => state.countries);
	const accepted = useMarketStore((state) => state.accepted);
	const setCountries = useMarketStore((state) => state.setCountries);

	if (market.loading)
		return (
			<div aria-busy="true" className="flex items-center gap-2.5 py-4 text-sm text-ink-2">
				<Spinner />
				<Trans>Loading the countries you chose…</Trans>
			</div>
		);

	const residence = market.residence ? placeOf(market.residence) : null;
	const groups = groupBySeverity(market.findings);
	const actionable = market.findings.filter((finding) => finding.severity !== "info").length;

	return (
		<div className="grid gap-5">
			<section aria-label={t`Countries`} className="grid gap-2">
				<CountryPicker value={market.countries} onChange={setCountries} />
				<p className="t-small text-ink-3">
					{countries === null ? (
						<Trans>
							These are the countries you chose in your career preferences. Changing them here only affects this visit.
						</Trans>
					) : (
						<Trans>
							Changing them here only affects this visit.{" "}
							<button type="button" className="text-accent-text underline" onClick={() => setCountries(null)}>
								Use my saved countries
							</button>
						</Trans>
					)}
				</p>
				{market.savedFailed && (
					<p role="alert" className="t-small text-danger-text">
						<Trans>Couldn't load your saved countries. You can still pick them here.</Trans>
					</p>
				)}
				<p className="t-small text-ink-3">
					{residence ? (
						<Trans>
							Where you live ({residence}) is separate from where you want to work. It is only used to decide whether to
							ask about moving.
						</Trans>
					) : (
						<Trans>
							Where you live is separate from where you want to work, and isn't set. Questions about moving are worded
							to fit either way.
						</Trans>
					)}
				</p>
			</section>

			{market.countries.length === 0 ? (
				<div className="flex gap-2.5 rounded-xl bg-sunken p-3 text-[13px] leading-[19px] text-ink-2">
					<Icon name="info" className="mt-px shrink-0" />
					<p>
						<Trans>
							Choose up to three countries and this tab shows what recruiters there usually expect on a resume. Nothing
							changes until you say so.
						</Trans>
					</p>
				</div>
			) : (
				<>
					<PresetPanel countries={market.countries} data={data} locked={locked} />

					{accepted.length > 0 && <AcceptedList locked={locked} />}

					<section aria-label={t`Country fit findings`} className="grid gap-3">
						<h3 className="t-row-title">
							{actionable > 0 ? (
								<Plural value={actionable} one="# thing to look at" other="# things to look at" />
							) : (
								<Trans>Nothing to change for these countries</Trans>
							)}
						</h3>
						{groups.length === 0 && (
							<p className="t-small text-ink-3">
								<Trans>
									Page size, dates, sections and contact details all match what readers there usually expect. That's a
									habit, not a promise of any result.
								</Trans>
							</p>
						)}
						{groups.map((group) => (
							<SeverityGroup key={group.severity} severity={group.severity}>
								{group.findings.map((finding) => (
									<FindingCard key={finding.id} finding={finding} all={market.findings} data={data} locked={locked} />
								))}
							</SeverityGroup>
						))}
					</section>

					<DetailsPanel countries={market.countries} residence={market.residence} data={data} locked={locked} />
				</>
			)}

			<p className="t-small text-ink-3">
				<Trans>
					These are common habits in each country, written from general guidance and not yet reviewed by someone who
					works there. They are not rules, and nothing here promises an interview or that software will accept your
					resume.
				</Trans>
			</p>
		</div>
	);
}

const SEVERITY: Record<MarketFindingSeverity, { icon: "warning-circle" | "info"; tone: string }> = {
	fix: { icon: "warning-circle", tone: "text-danger-text" },
	consider: { icon: "warning-circle", tone: "text-warn-text" },
	info: { icon: "info", tone: "text-info-text" },
};

function severityName(severity: MarketFindingSeverity) {
	return severity === "fix" ? t`Fix` : severity === "consider" ? t`Consider` : t`Good to know`;
}

function SeverityGroup({ severity, children }: { severity: MarketFindingSeverity; children: React.ReactNode }) {
	const { icon, tone } = SEVERITY[severity];
	return (
		<section aria-label={severityName(severity)} className="grid gap-1">
			<h4 className={cn("flex items-center gap-1.5 t-caption font-semibold", tone)}>
				<Icon name={icon} size={16} />
				{severityName(severity)}
			</h4>
			<ul className="grid">{children}</ul>
		</section>
	);
}

type FindingCardProps = { finding: MarketFinding; all: readonly MarketFinding[]; data: ResumeData; locked: boolean };

function FindingCard({ finding, all, data, locked }: FindingCardProps) {
	const conflicts = conflictingFindings(finding, all);
	const here = placesOf(finding.markets);
	const other = placesOf(conflicts.flatMap((entry) => entry.markets));
	return (
		<li data-market-finding={finding.id} className="grid gap-2 border-b border-line py-3.5">
			<div className="flex flex-wrap items-center gap-1.5">
				{finding.markets.map((code) => (
					<Badge key={code}>{placeOf(code)}</Badge>
				))}
			</div>
			<p className="t-small text-ink-2">{finding.message}</p>

			{finding.proposal && <ProposalBlock proposal={finding.proposal} locked={locked} />}

			{conflicts.length > 0 && (
				<p className="flex gap-2 rounded-md bg-warn-soft p-2.5 t-small text-warn-text">
					<Icon name="arrows-left-right" className="mt-0.5 shrink-0" />
					<span>
						<Trans>
							{here} and {other} want this done differently, so one resume can't match both. Accept the one for the
							country you're applying to now, or keep a separate copy of the resume for each.
						</Trans>
					</span>
				</p>
			)}

			{finding.question && <QuestionField finding={finding} data={data} locked={locked} />}
		</li>
	);
}

/** One proposed change: what it is, why, exactly what goes when it takes something off, then Accept and Reject. */
export function ProposalBlock({ proposal, locked }: { proposal: MarketProposal; locked: boolean }) {
	const rejected = useMarketStore((state) => state.rejected.includes(proposal.id));
	const reject = useMarketStore((state) => state.reject);
	const goes = whatGoes(proposal);
	const label = proposal.label;

	if (rejected)
		return (
			<p className="flex flex-wrap items-center gap-x-2 t-small text-ink-3">
				<Trans>You skipped “{label}”.</Trans>
				<Button variant="link" size="sm" className="text-sm/5" onClick={() => reject(proposal.id, false)}>
					<Trans>Show it again</Trans>
				</Button>
			</p>
		);

	return (
		<div className="grid gap-2 rounded-lg border border-line bg-sunken p-3">
			<p className="t-row-title">{proposal.label}</p>
			<p className="t-small text-ink-3">{proposal.why}</p>
			{goes !== null && (
				<p className="t-small text-ink-2">
					<Trans>This comes off your resume:</Trans>{" "}
					<q className="rounded-xs bg-danger-soft px-1 text-danger-text">{goes}</q>
				</p>
			)}
			<div className="flex flex-wrap gap-1.5 [&_button]:max-sm:h-10 [&_button]:max-sm:px-3.5 [&_button]:max-sm:text-sm">
				<Button
					size="sm"
					variant={proposal.removesContent ? "secondary" : "primary"}
					disabled={locked}
					aria-label={proposal.removesContent ? undefined : t`Accept: ${label}`}
					onClick={() => acceptMarketProposal(proposal)}
				>
					{proposal.removesContent ? <Trans>Take this off (you can undo)</Trans> : <Trans>Accept</Trans>}
				</Button>
				<Button size="sm" variant="ghost" aria-label={t`Reject: ${label}`} onClick={() => reject(proposal.id, true)}>
					<Trans>Reject</Trans>
				</Button>
			</div>
		</div>
	);
}

/** A question for the person: an empty field they fill in their own words, or a way to Write when it needs more. */
function QuestionField({ finding, data, locked }: { finding: MarketFinding; data: ResumeData; locked: boolean }) {
	const answer = useMarketStore((state) => state.answers[finding.id] ?? "");
	const setAnswer = useMarketStore((state) => state.setAnswer);
	const openInWrite = useOpenInWrite();
	const target = answerTargetOf(finding);
	const inputId = `market-answer-${finding.id}`;

	if (!finding.question || !target) return null;

	if (target.kind === "write") {
		const sectionId = target.section;
		const name = getResumeSectionTitle(data, sectionId);
		return (
			<div className="grid gap-1.5">
				<p className="t-small font-medium text-ink">{finding.question}</p>
				<p className="t-small text-ink-3">
					<Trans>Only you know this, so it's written in Write, in your own words. Skip it if it doesn't apply.</Trans>
				</p>
				<div>
					<Button size="sm" variant="secondary" onClick={() => openInWrite(sectionId)}>
						<Trans>Open {name} in Write</Trans>
					</Button>
				</div>
			</div>
		);
	}

	const edit = answerEdit(target, answer);
	return (
		<div className="grid gap-1.5">
			<label htmlFor={inputId} className="t-small font-medium text-ink">
				{finding.question}
			</label>
			<div className="flex gap-1.5">
				<Input
					id={inputId}
					value={answer}
					autoComplete="off"
					inputMode={target.kind === "phone" ? "tel" : undefined}
					onChange={(event) => setAnswer(finding.id, event.target.value)}
					className="min-w-0 flex-1"
				/>
				<Button
					size="sm"
					variant="secondary"
					disabled={locked || !edit}
					onClick={() => {
						if (!edit) return;
						if (applyTypedEdit(edit, t`Added to your resume.`)) setAnswer(finding.id, "");
					}}
				>
					<Trans>Add</Trans>
				</Button>
			</div>
			<p className="t-small text-ink-3">
				<Trans>Leave it blank if you'd rather not say. Nothing is added unless you type it and press Add.</Trans>
			</p>
		</div>
	);
}

/** The changes accepted in this visit, each with Undo (or "Undone" and a way to redo by accepting it again). */
function AcceptedList({ locked }: { locked: boolean }) {
	const accepted = useMarketStore((state) => state.accepted);
	// Whether a change still stands is read from the resume itself, so an undo from the toast, the editor's Undo or
	// another tab shows here too. A change whose reverse no longer applies has been taken back.
	const data = useResumeStore((state) => state.resume?.data);
	return (
		<section aria-label={t`Changes you accepted`} className="grid gap-1">
			<h3 className="t-row-title">
				<Trans>Changes you accepted</Trans>
			</h3>
			<ul className="grid">
				{accepted.map(({ proposal, undone: markedUndone }) => {
					const label = proposal.label;
					const undone = markedUndone || (data ? !revertMarketProposal(data, proposal).ok : false);
					return (
						<li key={proposal.id} className="flex items-center gap-2 border-b border-line py-2">
							<Icon name={undone ? "arrow-counter-clockwise" : "check-circle"} className="shrink-0 text-ink-3" />
							<span className={cn("min-w-0 flex-1 t-small", undone ? "text-ink-3 line-through" : "text-ink-2")}>
								{label}
							</span>
							{undone ? (
								<span className="t-caption text-ink-3">
									<Trans>Undone</Trans>
								</span>
							) : (
								<Button
									size="sm"
									variant="ghost"
									disabled={locked}
									aria-label={t`Undo: ${label}`}
									onClick={() => undoMarketProposal(proposal)}
								>
									<Trans>Undo</Trans>
								</Button>
							)}
						</li>
					);
				})}
			</ul>
		</section>
	);
}
