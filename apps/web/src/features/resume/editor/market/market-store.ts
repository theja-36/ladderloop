import type { MarketPreset } from "@reactive-resume/resume/market-preset";
import type { MarketProposal } from "@reactive-resume/resume/market-proposal";
import { create } from "zustand/react";

/** A change the person accepted in this visit, kept so it can be taken back from the list. */
export type AcceptedChange = { proposal: MarketProposal; country: string[]; undone: boolean };

/** "Make this resume fit {country}": its proposals are shown one at a time, never applied together. */
export type PresetRun = {
	country: string;
	preset: MarketPreset;
	index: number;
	accepted: number;
	skipped: number;
};

type MarketState = {
	/** The resume this state belongs to; it clears when another resume opens. */
	resumeId: string | null;
	/** Countries picked in this visit; null follows the saved target countries. Not saved anywhere. */
	countries: string[] | null;
	accepted: readonly AcceptedChange[];
	/** Proposal ids the person said no to this visit. The finding stays; only its change is set aside. */
	rejected: readonly string[];
	/** What was typed into question fields, by finding or prompt id. Never pre-filled. */
	answers: Readonly<Record<string, string>>;
	preset: PresetRun | null;
	bind: (resumeId: string | null) => void;
	setCountries: (countries: string[] | null) => void;
	setAnswer: (id: string, value: string) => void;
	reject: (id: string, rejected: boolean) => void;
	recordAccepted: (change: AcceptedChange) => void;
	markUndone: (id: string, undone: boolean) => void;
	setPreset: (run: PresetRun | null) => void;
};

const empty = { countries: null, accepted: [], rejected: [], answers: {}, preset: null } as const;

export const useMarketStore = create<MarketState>()((set) => ({
	resumeId: null,
	...empty,
	bind: (resumeId) => set((state) => (state.resumeId === resumeId ? state : { resumeId, ...empty })),
	setCountries: (countries) => set({ countries }),
	setAnswer: (id, value) => set((state) => ({ answers: { ...state.answers, [id]: value } })),
	reject: (id, rejected) =>
		set((state) => ({
			rejected: rejected ? [...new Set([...state.rejected, id])] : state.rejected.filter((entry) => entry !== id),
		})),
	recordAccepted: (change) =>
		set((state) => ({
			accepted: [...state.accepted.filter((entry) => entry.proposal.id !== change.proposal.id), change],
		})),
	markUndone: (id, undone) =>
		set((state) => ({
			accepted: state.accepted.map((entry) => (entry.proposal.id === id ? { ...entry, undone } : entry)),
		})),
	setPreset: (preset) => set({ preset }),
}));
