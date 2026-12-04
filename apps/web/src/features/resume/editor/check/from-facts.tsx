import type { Proposal } from "@reactive-resume/resume/proposals";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import { collectPassages, getProposalState, readTarget } from "@reactive-resume/resume/proposals";
import { Button } from "@reactive-resume/ui/components/button";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { toast } from "@reactive-resume/ui/components/toast";
import { formatList } from "@reactive-resume/utils/locale";
import { ChangeSet } from "../proposals/proposal-list";
import { acceptResumeProposals } from "../proposals/proposals";
import { describeEntry } from "../write/model";
import { getSectionName } from "./issues";
import { factProposal, placesFor } from "./places";
import { savePendingChanges, useIsResumeLocked, useResumeStore } from "@/features/resume/builder/draft";
import { toastError } from "@/libs/error-message";
import { client, orpc } from "@/libs/orpc/client";

type Posting = {
	posting: string;
	applicationId: string | null;
	company?: string | undefined;
	role?: string | undefined;
	location?: string | undefined;
};

type FromFactsProps = Posting & {
	data: ResumeData;
	/** The posting's terms the resume doesn't have yet, as the posting writes them. */
	missing: readonly { term: string; label: string }[];
};

const loadAtsPdf = () => import("@reactive-resume/resume/ats-pdf");

/** Tailoring without a model: confirmed facts that cover a missing term, each reviewed as a before-and-after edit. */
export function FromFacts(props: FromFactsProps) {
	const [open, setOpen] = useState(false);
	return (
		<details
			className="rounded-lg border-[1.5px] border-outline"
			onToggle={(event) => setOpen(event.currentTarget.open)}
		>
			<summary className="cursor-pointer px-3.5 py-2.5 text-[13px]/[18px] font-medium text-accent-text">
				<Trans>Add from your facts, without AI</Trans>
			</summary>
			{open && (
				<div className="grid gap-3 border-t border-line p-3.5">
					<Suggestions {...props} />
				</div>
			)}
		</details>
	);
}

function Suggestions({ data, missing, posting, applicationId, company, role, location }: FromFactsProps) {
	const id = useId();
	const resumeId = useResumeStore((state) => state.resume?.id ?? "");
	const applications = useResumeStore((state) => state.proposalApplications);
	const locked = useIsResumeLocked();
	const facts = useQuery(orpc.career.facts.queryOptions({ input: { applicationId } }));
	const engine = useQuery({ queryKey: ["ats-pdf-engine"], queryFn: loadAtsPdf, staleTime: Number.POSITIVE_INFINITY });
	const [chosenPlace, setChosenPlace] = useState<Record<string, string>>({});
	const [wording, setWording] = useState<Record<string, string>>({});
	const [rejected, setRejected] = useState<ReadonlySet<string>>(new Set());
	// Accepted edits stay listed: once applied, their terms are no longer missing.
	const [accepted, setAccepted] = useState<Record<string, Proposal>>({});
	const versioned = useRef(false);

	const places = placesFor(
		collectPassages(data, {
			includeEmpty: true,
			summary: getSectionName(data, "summary"),
			sectionTitle: (sectionId) => getSectionName(data, sectionId),
			entryTitle: (type, entry) => describeEntry(type as never, entry as never).title,
			bullet: (n) => t`bullet ${n}`,
			paragraph: (n) => t`paragraph ${n}`,
		}),
		(passage) => readTarget(data, passage.target),
	);

	const labelOf = new Map(missing.map((term) => [term.term, term.label]));
	const matches = (facts.data ?? [])
		.filter((fact) => fact.status === "active" && fact.category !== "preference")
		.map((fact) => ({
			fact,
			covers:
				engine.data
					?.matchJobDescription({ jobDescription: posting, resumeText: fact.text, company, role, location })
					.terms.flatMap((term) => (term.resumeCount > 0 ? (labelOf.get(term.term) ?? []) : [])) ?? [],
		}))
		.filter((match) => match.covers.length > 0 || accepted[match.fact.id])
		.slice(0, 8);

	const keep = useMutation({
		mutationFn: async (name: string) => {
			if (!(await savePendingChanges(resumeId)))
				throw new Error(t`Couldn't save your changes. Try again before continuing.`);
			await client.resume.createVersion({ resumeId, name: name.slice(0, 80) });
		},
		onError: (error: Error) => toastError(error, t`Couldn't keep a version. Try again.`),
	});

	if (facts.isPending || engine.isPending)
		return (
			<p role="status" className="text-[13px]/[18px] text-ink-2">
				<Trans>Loading…</Trans>
			</p>
		);
	if (facts.isError || engine.isError)
		return (
			<p role="alert" className="text-[13px]/[18px] text-danger-text">
				<Trans>Couldn't read your facts. Close this and try again.</Trans>
			</p>
		);
	if (matches.length === 0)
		return (
			<p className="text-[13px]/[18px] text-ink-2">
				<Trans>
					None of your facts mentions a missing term. If you've done something that does, add it in Career, under
					Knowledge.
				</Trans>
			</p>
		);
	if (places.length === 0)
		return (
			<p className="text-[13px]/[18px] text-ink-2">
				<Trans>Add an experience or project entry first, so there's somewhere to put a line.</Trans>
			</p>
		);

	const fallback =
		places.find((place) => place.passage.target.sectionId === "experience") ??
		places.find((place) => place.passage.target.sectionId === "projects") ??
		places[0];

	const accept = async (factId: string, proposal: Proposal) => {
		// The resume as it was before this tailoring is kept once, in History.
		if (!versioned.current) {
			try {
				await keep.mutateAsync(t`Before adding from facts`);
				versioned.current = true;
			} catch {
				return;
			}
		}
		const result = acceptResumeProposals([proposal]);
		if (result.applied.length > 0) setAccepted((current) => ({ ...current, [factId]: proposal }));
	};

	return (
		<>
			<p className="text-xs/4 text-ink-3">
				<Trans>
					Your own sentences, added word for word. Edit the wording before you accept it if it reads better another way.
				</Trans>
			</p>
			{matches.map(({ fact, covers }, index) => {
				const place = places.find((entry) => entry.key === chosenPlace[fact.id]) ?? fallback;
				if (!place) return null;
				const covered = formatList(document.documentElement.lang || "en", covers);
				const proposal =
					accepted[fact.id] ??
					factProposal({
						factId: fact.id,
						text: wording[fact.id] ?? fact.text,
						place,
						why: t`Your fact, which mentions ${covered}`,
					});
				if (!proposal) return null;
				const state = rejected.has(proposal.id) ? "rejected" : getProposalState(data, proposal, applications);
				const number = index + 1;
				return (
					<div key={fact.id} className="grid gap-2">
						{!accepted[fact.id] && (
							<div className="grid gap-1">
								<label htmlFor={`${id}-${fact.id}`} className="text-[13px]/[18px] font-medium text-ink-2">
									<Trans>Add line {number} to</Trans>
								</label>
								<NativeSelect
									id={`${id}-${fact.id}`}
									value={place.key}
									onChange={(event) => setChosenPlace({ ...chosenPlace, [fact.id]: event.target.value })}
								>
									{places.map((entry) => (
										<option key={entry.key} value={entry.key}>
											{entry.label}
										</option>
									))}
								</NativeSelect>
							</div>
						)}
						<ChangeSet
							compact
							untitled
							proposals={[proposal]}
							states={[state]}
							locked={locked || keep.isPending}
							factText={() => fact.text}
							onAccept={() => void accept(fact.id, proposal)}
							onReject={() => setRejected(new Set([...rejected, proposal.id]))}
							onRestore={() => setRejected(new Set([...rejected].filter((entry) => entry !== proposal.id)))}
							onEdit={(_, text) => {
								setWording({ ...wording, [fact.id]: text });
								return Promise.resolve();
							}}
						/>
					</div>
				);
			})}
			{Object.keys(accepted).length > 0 && (
				<Button
					size="sm"
					variant="secondary"
					className="w-fit"
					loading={keep.isPending}
					onClick={() =>
						keep.mutate(company ? t`Tailored for ${company}` : t`Tailored`, {
							onSuccess: () => toast.add({ type: "success", description: t`Kept as a version in History.` }),
						})
					}
				>
					<Trans>Keep this version</Trans>
				</Button>
			)}
		</>
	);
}
