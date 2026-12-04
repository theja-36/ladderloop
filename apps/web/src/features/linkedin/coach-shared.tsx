import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useCallback, useState } from "react";
import { hasOpenSlots } from "@reactive-resume/resume/linkedin-coach-plans";
import { Button } from "@reactive-resume/ui/components/button";
import { toast } from "@reactive-resume/ui/components/toast";

/** Puts text on the person's clipboard so they can paste it into LinkedIn themselves. lol sends nothing anywhere. */
export function copyText(text: string): Promise<boolean> {
	return navigator.clipboard.writeText(text).then(
		() => {
			toast.add({
				type: "success",
				description: hasOpenSlots(text)
					? t`Copied. Fill in the [brackets] before you paste it into LinkedIn.`
					: t`Copied. Paste it into LinkedIn yourself.`,
			});
			return true;
		},
		() => {
			toast.add({ type: "error", description: t`Couldn't copy. Select the text and copy it.` });
			return false;
		},
	);
}

export function CopyButton({ text, label, className }: { text: string; label: string; className?: string }) {
	return (
		<Button
			size="sm"
			variant="secondary"
			className={className ?? "w-fit"}
			aria-label={label}
			disabled={!text.trim()}
			onClick={() => void copyText(text)}
		>
			<Trans>Copy</Trans>
		</Button>
	);
}

export type Decision = "accepted" | "rejected";

/** What the person decided about each proposal, kept in this tab only. A decision changes nothing outside the page. */
export function useDecisions() {
	const [decisions, setDecisions] = useState<Record<string, Decision>>({});
	const decide = useCallback(
		(id: string, decision: Decision | null) =>
			setDecisions((current) => {
				const { [id]: _removed, ...rest } = current;
				return decision ? { ...rest, [id]: decision } : rest;
			}),
		[],
	);
	return { decisions, decide };
}

/** Accept copies the text for the person to paste; reject sets it aside. Neither touches LinkedIn or the resume. */
export function DecisionButtons({
	decision,
	onDecide,
	text,
	subject,
	acceptLabel,
}: {
	decision: Decision | undefined;
	onDecide: (decision: Decision | null) => void;
	/** Copied on accept. Absent when there is nothing to paste. */
	text: string | null;
	subject: string;
	acceptLabel?: string;
}) {
	if (decision)
		return (
			<div className="flex flex-wrap items-center gap-2">
				<span role="status" className="text-[13px]/[18px] font-medium text-ink-2">
					{decision === "accepted" ? (
						<Trans>Accepted. Paste it into LinkedIn yourself.</Trans>
					) : (
						<Trans>Set aside.</Trans>
					)}
				</span>
				{decision === "accepted" && text && <CopyButton text={text} label={t`Copy again: ${subject}`} />}
				<Button
					size="sm"
					variant="ghost"
					aria-label={t`Undo the decision on ${subject}`}
					onClick={() => onDecide(null)}
				>
					<Trans>Undo</Trans>
				</Button>
			</div>
		);
	return (
		<div className="flex flex-wrap gap-2">
			<Button
				size="sm"
				aria-label={t`Accept and copy: ${subject}`}
				onClick={() => {
					if (text) void copyText(text);
					onDecide("accepted");
				}}
			>
				{acceptLabel ?? <Trans>Accept and copy</Trans>}
			</Button>
			<Button size="sm" variant="secondary" aria-label={t`Reject: ${subject}`} onClick={() => onDecide("rejected")}>
				<Trans>Reject</Trans>
			</Button>
		</div>
	);
}

const weekKeyFor = (week: string) => `lol.linkedin.todos.${week}`;

/** Which steps of this week's list the person ticked. Only step ids are kept in the browser, never any profile text. */
export function useWeekTicks(week: string) {
	const [ticked, setTicked] = useState<string[]>(() => {
		try {
			const raw = window.localStorage.getItem(weekKeyFor(week));
			const parsed: unknown = raw ? JSON.parse(raw) : [];
			return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
		} catch {
			return [];
		}
	});
	const toggle = useCallback(
		(id: string) =>
			setTicked((current) => {
				const next = current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id];
				try {
					window.localStorage.setItem(weekKeyFor(week), JSON.stringify(next));
				} catch {
					// Storage can be blocked; the ticks then last until the page closes.
				}
				return next;
			}),
		[week],
	);
	return { ticked, toggle };
}
