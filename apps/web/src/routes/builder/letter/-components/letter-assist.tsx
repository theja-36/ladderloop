import type { CoverLetter } from "@reactive-resume/schema/cover-letter/data";
import type { MouseEvent } from "react";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { Checkbox } from "@reactive-resume/ui/components/checkbox";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { toast } from "@reactive-resume/ui/components/toast";
import { useLetterEditorStore } from "@/features/letters/store";
import { toastError } from "@/libs/error-message";
import { client, orpc } from "@/libs/orpc/client";

type Props = { letter: CoverLetter; disabled: boolean; onUsed: () => void };
type Finding = Awaited<ReturnType<typeof client.coverLetters.check>>["findings"][number];

/** Saves what's on screen, then keeps a named copy of the letter as it now reads. */
async function keepVersion(id: string, name: string) {
	if (!(await useLetterEditorStore.getState().flush()))
		throw new Error(t`Couldn't save your changes. Try again before continuing.`);
	await client.coverLetters.createVersion({ id, name: name.slice(0, 120) });
}

const words = (html: string) =>
	new DOMParser().parseFromString(html.replaceAll(/<\/(p|li)>/g, "$&\n"), "text/html").body.textContent?.trim() ?? "";

function findingText({ code, detail }: Finding) {
	if (code === "placeholder") return t`Still to fill in: ${detail}`;
	if (code === "unsupported-number")
		return t`${detail} isn't in your facts, your resume or the posting. Check it, or remove it.`;
	if (code === "other-company") return t`Names ${detail}, an employer on another application.`;
	if (code === "company-missing") return t`Doesn't name ${detail}.`;
	if (code === "long") return t`${detail} words. Most letters read better under 400.`;
	return t`The letter is empty.`;
}

type FactChoiceProps = { applicationId: string; chosen: string[]; onChange: (ids: string[]) => void };

/** Mounted only while the builder is open, so a closed letter asks for nothing. */
function FactChoice({ applicationId, chosen, onChange }: FactChoiceProps) {
	const facts = useQuery(orpc.career.facts.queryOptions({ input: { applicationId } }));
	return (
		<fieldset className="grid max-h-48 gap-1.5 overflow-y-auto">
			<legend className="pb-1 text-[13px]/[18px] font-medium text-ink-2">
				<Trans>Facts to include, in this order</Trans>
			</legend>
			{facts.data?.map((fact) => (
				<label key={fact.id} className="flex items-start gap-2 text-[13px]/[18px] text-ink-2">
					<Checkbox
						checked={chosen.includes(fact.id)}
						disabled={chosen.length >= 4 && !chosen.includes(fact.id)}
						onCheckedChange={(on) =>
							onChange(on === true ? [...chosen, fact.id] : chosen.filter((id) => id !== fact.id))
						}
					/>
					<span className="min-w-0 [overflow-wrap:anywhere]">{fact.text}</span>
				</label>
			))}
			{facts.data?.length === 0 && (
				<p className="text-[13px]/[18px] text-ink-3">
					<Trans>No facts yet. Add some in Career, under Knowledge.</Trans>
				</p>
			)}
		</fieldset>
	);
}

/**
 * The editor above drops its toolbar when it loses focus, which moves everything below it between a press and its
 * release. Keeping focus where it is stops the click from landing on nothing.
 */
const keepFocus = (event: MouseEvent) => event.preventDefault();

/** A model-free way to start a letter from confirmed facts, and a check before it is used. */
export function LetterAssist({ letter, disabled, onUsed }: Props) {
	const queryClient = useQueryClient();
	const id = useId();
	const edit = useLetterEditorStore((state) => state.edit);
	const [tone, setTone] = useState<"formal" | "warm" | "direct">("direct");
	const [length, setLength] = useState<"short" | "standard">("short");
	const [factIds, setFactIds] = useState<string[]>([]);
	const [findings, setFindings] = useState<Finding[] | null>(null);
	const [checkedContent, setCheckedContent] = useState("");
	const [building, setBuilding] = useState(false);
	const applicationId = letter.sourceApplicationId;
	const failed = (error: Error) => toastError(error, t`Couldn't do that. Try again.`);
	const versionsChanged = () =>
		queryClient.invalidateQueries({
			queryKey: orpc.coverLetters.listVersions.queryKey({ input: { id: letter.id } }),
		});
	const compose = useMutation({
		mutationFn: () => client.coverLetters.compose({ id: letter.id, factIds, tone, length }),
		onError: failed,
	});
	const use = useMutation({
		mutationFn: async (html: string) => {
			if (words(letter.content)) await keepVersion(letter.id, t`Before building from facts`);
			edit({ content: html });
		},
		onSuccess: () => {
			compose.reset();
			setFindings(null);
			onUsed();
			void versionsChanged();
		},
		onError: failed,
	});
	const check = useMutation({
		mutationFn: async () => {
			if (!(await useLetterEditorStore.getState().flush()))
				throw new Error(t`Couldn't save your changes. Try again before continuing.`);
			const content = useLetterEditorStore.getState().letter?.content ?? "";
			const result = await client.coverLetters.check({ id: letter.id });
			setCheckedContent(content);
			setFindings(result.findings);
		},
		onError: failed,
	});
	const approve = useMutation({
		mutationFn: () => {
			const day = new Date().toLocaleDateString();
			return keepVersion(letter.id, t`Reviewed ${day}`);
		},
		onSuccess: () => {
			toast.add({ type: "success", description: t`Kept as a reviewed version in History.` });
			void versionsChanged();
		},
		onError: failed,
	});
	// A check speaks only for the text it read.
	const current = findings && checkedContent === letter.content ? findings : null;
	const blocking = current?.some((finding) => ["placeholder", "empty", "other-company"].includes(finding.code));
	const html = compose.data?.html;

	return (
		<div className="flex flex-col gap-2">
			{applicationId ? (
				<details
					className="rounded-lg border-[1.5px] border-outline"
					onToggle={(event) => setBuilding(event.currentTarget.open)}
				>
					<summary
						onMouseDown={keepFocus}
						className="cursor-pointer px-3.5 py-2.5 text-[13px]/[18px] font-medium text-accent-text"
					>
						<Trans>Build from your facts, without AI</Trans>
					</summary>
					<div className="grid gap-3 border-t border-line p-3.5">
						<div className="grid grid-cols-2 gap-3">
							<div className="grid gap-1.5">
								<label htmlFor={`${id}-tone`} className="text-[13px]/[18px] font-medium text-ink-2">
									<Trans>Tone</Trans>
								</label>
								<NativeSelect
									id={`${id}-tone`}
									value={tone}
									onChange={(event) => setTone(event.target.value as typeof tone)}
								>
									<option value="direct">{t`Direct`}</option>
									<option value="warm">{t`Warm`}</option>
									<option value="formal">{t`Formal`}</option>
								</NativeSelect>
							</div>
							<div className="grid gap-1.5">
								<label htmlFor={`${id}-length`} className="text-[13px]/[18px] font-medium text-ink-2">
									<Trans>Length</Trans>
								</label>
								<NativeSelect
									id={`${id}-length`}
									value={length}
									onChange={(event) => setLength(event.target.value as typeof length)}
								>
									<option value="short">{t`Short, 2 facts`}</option>
									<option value="standard">{t`Standard, 4 facts`}</option>
								</NativeSelect>
							</div>
						</div>
						{building && <FactChoice applicationId={applicationId} chosen={factIds} onChange={setFactIds} />}
						<Button
							size="sm"
							variant="secondary"
							className="w-fit"
							disabled={disabled}
							loading={compose.isPending}
							onClick={() => compose.mutate()}
						>
							<Trans>Preview</Trans>
						</Button>
						{html && (
							<div className="grid gap-2" role="region" aria-label={t`Built text`}>
								<p className="rounded-md bg-sunken p-3 text-[13px]/[19px] [overflow-wrap:anywhere] whitespace-pre-line text-ink">
									{words(html)}
								</p>
								<p className="text-xs/4 text-ink-3">
									<Trans>
										Template wording is in English. Parts in [square brackets] are yours to write. Your current text is
										kept in History.
									</Trans>
								</p>
								<Button
									size="sm"
									className="w-fit"
									disabled={disabled}
									loading={use.isPending}
									onClick={() => use.mutate(html)}
								>
									<Trans>Use this text</Trans>
								</Button>
							</div>
						)}
					</div>
				</details>
			) : (
				<p className="text-xs/4 text-ink-3">
					<Trans>Link an application to build a letter from your facts without AI.</Trans>
				</p>
			)}
			<div className="flex flex-wrap gap-2">
				<Button
					size="sm"
					variant="secondary"
					loading={check.isPending}
					onMouseDown={keepFocus}
					onClick={() => check.mutate()}
				>
					<Trans>Check the letter</Trans>
				</Button>
				{current && !blocking && (
					<Button size="sm" loading={approve.isPending} onMouseDown={keepFocus} onClick={() => approve.mutate()}>
						<Trans>Keep as reviewed</Trans>
					</Button>
				)}
			</div>
			<div role="status">
				{current &&
					(current.length === 0 ? (
						<p className="text-[13px]/[18px] text-ink-2">
							<Trans>No unfilled part, unsourced number or other employer found. Still read it through.</Trans>
						</p>
					) : (
						<ul className="grid list-disc gap-1 ps-5 text-[13px]/[18px] text-warn-text">
							{current.map((finding) => (
								<li key={`${finding.code}-${finding.detail}`}>{findingText(finding)}</li>
							))}
						</ul>
					))}
			</div>
		</div>
	);
}
