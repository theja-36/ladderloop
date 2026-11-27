import type { SavedData, SavedItem } from "./hooks";
import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { toast } from "@reactive-resume/ui/components/toast";
import { SectionHeading } from "@/components/calm/section-heading";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

/** The user's own notes for talking an offer over. Stored with the offer; not sent to the employer or to a model. */
export function NegotiationNotes({ offer }: { offer: SavedItem & { data: SavedData<"offer"> } }) {
	const { t } = useLingui();
	const queryClient = useQueryClient();
	const saved = offer.data.negotiationNotes ?? "";
	const [notes, setNotes] = useState(saved);
	const save = useMutation({
		...orpc.career.saveOfferNotes.mutationOptions(),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: orpc.career.savedItems.key() });
			toast.add({ description: t`Notes saved` });
		},
		onError: (error) => toastError(error, t`Couldn't save your notes. Try again.`),
	});

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				save.mutate({ id: offer.id, notes });
			}}
		>
			<SectionHeading>
				<Trans>Negotiation notes</Trans>
			</SectionHeading>
			<label htmlFor="negotiation-notes" className="block pb-2 text-[13px]/[18px] text-ink-3">
				<Trans>What to ask for, your reasons and your limit. Private to you and not sent to any AI model.</Trans>
			</label>
			<Textarea
				id="negotiation-notes"
				value={notes}
				maxLength={4000}
				onChange={(event) => setNotes(event.target.value)}
			/>
			<Button
				type="submit"
				size="sm"
				variant="secondary"
				className="mt-2"
				disabled={notes === saved}
				loading={save.isPending}
			>
				<Trans>Save notes</Trans>
			</Button>
		</form>
	);
}
