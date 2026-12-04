import type { Proposal } from "./proposals";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import type { Operation } from "fast-json-patch";
import { fnv1a } from "@reactive-resume/utils/string";
import { applyResumePatches, ResumePatchError } from "./patch";
import { applyProposal } from "./proposals";

/**
 * Proposals from the country-aware resume engine. Like every other automated change, none is applied until the person
 * accepts it, each is accepted or rejected on its own, and each can be taken back. Three shapes:
 *
 * - `patch`: JSON Patch operations guarded by `test` operations, with the operations that undo them. Hides, titles,
 *   formats, section order and empty draft entries. Never removes content.
 * - `custom-field-removal`: takes one contact-line field off the resume (the only removal the engine ever offers, and
 *   only from a check finding, never from a preset). Located by id at apply time, so accepting several in any order
 *   works, and the removed field is kept so reverting puts it back.
 * - `text`: a reworded passage, the same record Check and the assistant use (`proposals.ts`).
 */
export type MarketPatchProposal = {
	kind: "patch";
	id: string;
	/** Short label for the accept button, for example "Hide the photo". */
	label: string;
	/** One plain line on why; names the convention, never a rule of law. */
	why: string;
	/** Country codes whose conventions this change follows. */
	markets: string[];
	operations: Operation[];
	/** Undoes `operations` on a resume that still holds the applied state. */
	inverse: Operation[];
	removesContent: false;
};

export type MarketCustomFieldRemovalProposal = {
	kind: "custom-field-removal";
	id: string;
	label: string;
	why: string;
	markets: string[];
	fieldId: string;
	/** The text being taken off, so the person sees exactly what goes. */
	text: string;
	/** Where it was, so reverting puts it back in place. */
	index: number;
	field: ResumeData["basics"]["customFields"][number];
	removesContent: true;
};

export type MarketTextProposal = {
	kind: "text";
	id: string;
	label: string;
	why: string;
	markets: string[];
	proposal: Proposal;
	removesContent: false;
};

export type MarketProposal = MarketPatchProposal | MarketCustomFieldRemovalProposal | MarketTextProposal;

export type MarketProposalResult = { ok: true; resume: ResumeData } | { ok: false; reason: string };

/** A short stable id from what the change does, so the same change from two countries is one proposal. */
export const marketProposalId = (parts: unknown): string => `mp_${fnv1a(JSON.stringify(parts)).toString(36)}`;

const STALE = "The resume changed since this was suggested. Check again to get a fresh suggestion.";

/** Operations that set `path` from `before` to `after`, guarded so a changed resume rejects them. */
export function replaceOperations(path: string, before: unknown, after: unknown) {
	return {
		operations: [
			{ op: "test", path, value: before },
			{ op: "replace", path, value: after },
		] as Operation[],
		inverse: [
			{ op: "test", path, value: after },
			{ op: "replace", path, value: before },
		] as Operation[],
	};
}

function run(resume: ResumeData, operations: Operation[]): MarketProposalResult {
	try {
		return { ok: true, resume: applyResumePatches(resume, operations) };
	} catch (error) {
		if (error instanceof ResumePatchError) return { ok: false, reason: STALE };
		return { ok: false, reason: error instanceof Error ? error.message : STALE };
	}
}

function runText(resume: ResumeData, proposal: Proposal): MarketProposalResult {
	const draft = structuredClone(resume);
	return applyProposal(draft, proposal) ? { ok: true, resume: draft } : { ok: false, reason: STALE };
}

/** The resume with the proposal applied, or the reason it can't be (it never throws, and never mutates `resume`). */
export function applyMarketProposal(resume: ResumeData, proposal: MarketProposal): MarketProposalResult {
	if (proposal.kind === "patch") return run(resume, proposal.operations);
	if (proposal.kind === "text") return runText(resume, proposal.proposal);
	const index = resume.basics.customFields.findIndex((field) => field.id === proposal.fieldId);
	if (index < 0) return { ok: false, reason: STALE };
	return run(resume, [
		{ op: "test", path: `/basics/customFields/${index}/text`, value: proposal.field.text },
		{ op: "remove", path: `/basics/customFields/${index}` },
	]);
}

/** The resume with an applied proposal taken back. */
export function revertMarketProposal(resume: ResumeData, proposal: MarketProposal): MarketProposalResult {
	if (proposal.kind === "patch") return run(resume, proposal.inverse);
	if (proposal.kind === "text")
		return runText(resume, {
			...proposal.proposal,
			before: proposal.proposal.after,
			after: proposal.proposal.before,
		});
	if (resume.basics.customFields.some((field) => field.id === proposal.fieldId)) return { ok: false, reason: STALE };
	const at = Math.min(proposal.index, resume.basics.customFields.length);
	return run(resume, [{ op: "add", path: `/basics/customFields/${at}`, value: proposal.field }]);
}

export type MarketProposalBatch = {
	resume: ResumeData;
	applied: MarketProposal[];
	stale: { proposal: MarketProposal; reason: string }[];
};

/** Applies the proposals the person accepted, in order; one that no longer fits is reported, not forced. */
export function applyMarketProposals(resume: ResumeData, proposals: readonly MarketProposal[]): MarketProposalBatch {
	return applyMarketProposalsWith(resume, proposals, applyMarketProposal);
}

/** Takes back applied proposals, last first. */
export function revertMarketProposals(resume: ResumeData, proposals: readonly MarketProposal[]): MarketProposalBatch {
	return applyMarketProposalsWith(resume, [...proposals].reverse(), revertMarketProposal);
}

function applyMarketProposalsWith(
	resume: ResumeData,
	proposals: readonly MarketProposal[],
	apply: (resume: ResumeData, proposal: MarketProposal) => MarketProposalResult,
): MarketProposalBatch {
	const batch: MarketProposalBatch = { resume, applied: [], stale: [] };
	for (const proposal of proposals) {
		const result = apply(batch.resume, proposal);
		if (result.ok) {
			batch.resume = result.resume;
			batch.applied.push(proposal);
		} else batch.stale.push({ proposal, reason: result.reason });
	}
	return batch;
}
