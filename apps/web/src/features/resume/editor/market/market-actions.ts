import type { MarketProposal } from "@reactive-resume/resume/market-proposal";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { t } from "@lingui/core/macro";
import { applyMarketProposal, revertMarketProposal } from "@reactive-resume/resume/market-proposal";
import { toast } from "@reactive-resume/ui/components/toast";
import { useBreakpoint } from "@reactive-resume/ui/hooks/use-breakpoint";
import { useEditorStore } from "../store";
import { useEditorMode } from "../use-editor-mode";
import { revealSelectionInPanel } from "../write/reveal";
import { useMarketStore } from "./market-store";
import { useResumeStore } from "@/features/resume/builder/draft";
import { undoToast } from "@/features/resume/builder/undo-toast";

/** Saves a whole new version of the data as one undo step, the way every other accepted proposal is saved. */
function save(next: ResumeData) {
	useResumeStore.getState().updateResumeData(
		(draft) => {
			Object.assign(draft, next);
		},
		{ newStep: true },
	);
}

function openResume() {
	const resume = useResumeStore.getState().resume;
	if (!resume) return null;
	if (resume.isLocked) {
		toast.add({ description: t`This resume is locked. Unlock it to make changes.` });
		return null;
	}
	return resume;
}

/** Takes an accepted change back. Used by the session list and by the toast once later edits sit on top. */
export function undoMarketProposal(proposal: MarketProposal): boolean {
	const resume = openResume();
	if (!resume) return false;
	const result = revertMarketProposal(resume.data, proposal);
	if (!result.ok) {
		toast.add({ type: "error", description: result.reason });
		return false;
	}
	save(result.resume);
	useMarketStore.getState().markUndone(proposal.id, true);
	return true;
}

/** Applies one proposal the person accepted. Returns false, and says why, when it no longer fits the resume. */
export function acceptMarketProposal(proposal: MarketProposal): boolean {
	const resume = openResume();
	if (!resume) return false;
	const result = applyMarketProposal(resume.data, proposal);
	if (!result.ok) {
		toast.add({ type: "error", description: result.reason });
		return false;
	}
	save(result.resume);
	useMarketStore.getState().recordAccepted({ proposal, country: proposal.markets, undone: false });
	useMarketStore.getState().reject(proposal.id, false);
	undoToast(proposal.removesContent ? t`Taken off the resume.` : t`Change accepted.`, {
		restore: () => undoMarketProposal(proposal),
	});
	return true;
}

/** Runs an edit the person typed words for (an answer or a detail), as one undo step with a toast. */
export function applyTypedEdit(edit: (draft: ResumeData) => void, message: string): boolean {
	if (!openResume()) return false;
	useResumeStore.getState().updateResumeData(edit, { newStep: true });
	undoToast(message);
	return true;
}

/** Opens Write on a section (or the header for Basics), as Check's "open in Write" does. */
export function useOpenInWrite() {
	const [, setMode] = useEditorMode();
	const breakpoint = useBreakpoint();
	return (section: string) => {
		setMode("write");
		if (breakpoint === "mobile") useEditorStore.setState({ mobileView: "write" });
		revealSelectionInPanel(section === "basics" ? { kind: "header" } : { kind: "section", sectionId: section });
	};
}
