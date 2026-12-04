import type { Application } from "@/features/applications/types";
import type { GuideFinding, GuideReadiness } from "@reactive-resume/schema/guide";
import type { ReactNode } from "react";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { Skeleton } from "@reactive-resume/ui/components/skeleton";
import { cn } from "@reactive-resume/utils/style";
import { guideBasisLabel, guideCopy, guideLevelLabel } from "./copy";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

type Open = { details: (opener: HTMLButtonElement) => void; apply: () => void; fit: () => void };

/** Before applying: what to look at, why, and where. Suggestions only; nothing here blocks or changes anything. */
export function ReadinessChecklist({ application, open }: { application: Application; open: Open }) {
	const { t } = useLingui();
	const query = useQuery(orpc.guide.readiness.queryOptions({ input: { applicationId: application.id } }));
	const failed = (error: Error) => toastError(error, t`Couldn't save that. Try again.`);
	const dismiss = useMutation({ ...orpc.guide.dismiss.mutationOptions(), onError: failed });
	const restore = useMutation({ ...orpc.guide.restore.mutationOptions(), onError: failed });
	if (query.isPending) return <Skeleton className="h-24 rounded-lg" />;
	if (query.isError)
		return (
			<p role="alert" className="text-[13px]/[18px] text-danger-text">
				<Trans>Your application couldn't be checked, so nothing here says it's ready.</Trans>{" "}
				<button type="button" className="font-medium underline" onClick={() => void query.refetch()}>
					<Trans>Try again</Trans>
				</button>
			</p>
		);
	const documentLink = (finding: GuideFinding): ReactNode => {
		const className = "font-medium text-accent-text underline-offset-2 hover:underline";
		if (finding.target === "resume" && application.resumeId)
			return (
				<Link to="/builder/$resumeId" params={{ resumeId: application.resumeId }} className={className}>
					<Trans>Open resume</Trans>
				</Link>
			);
		if (finding.target === "letter" && application.coverLetterId)
			return (
				<Link
					to="/builder/letter/$coverLetterId"
					params={{ coverLetterId: application.coverLetterId }}
					className={className}
				>
					<Trans>Open letter</Trans>
				</Link>
			);
		if (finding.target === "details")
			return (
				<button type="button" className={className} onClick={(event) => open.details(event.currentTarget)}>
					<Trans>Open details</Trans>
				</button>
			);
		if (finding.target === "apply" || finding.target === "fit")
			return (
				<button type="button" className={className} onClick={finding.target === "fit" ? open.fit : open.apply}>
					{finding.target === "fit" ? <Trans>Open fit</Trans> : <Trans>Open documents and answers</Trans>}
				</button>
			);
		return null;
	};
	return (
		<ReadinessList
			readiness={query.data}
			action={documentLink}
			busy={dismiss.isPending || restore.isPending}
			onDismiss={(rule) => dismiss.mutate({ scope: application.id, rule })}
			onRestore={(rule) => restore.mutate({ scope: application.id, rule })}
		/>
	);
}

export function ReadinessList({
	readiness,
	action,
	busy,
	onDismiss,
	onRestore,
}: {
	readiness: GuideReadiness;
	action: (finding: GuideFinding) => ReactNode;
	busy: boolean;
	onDismiss: (rule: GuideFinding["rule"]) => void;
	onRestore: (rule: GuideFinding["rule"]) => void;
}) {
	const { i18n, t } = useLingui();
	const [showDismissed, setShowDismissed] = useState(false);
	const { findings, dismissed } = readiness;
	const toLookAt = findings.filter((finding) => finding.level !== "note").length;
	const setAside = dismissed.length;
	return (
		<section aria-labelledby="readiness-title" className="grid gap-2">
			<h3 id="readiness-title" className="t-section-title text-ink">
				<Trans>Before you apply</Trans>
			</h3>
			<p className="text-[13px]/[18px] text-ink-3" aria-live="polite">
				{toLookAt === 0 ? (
					<Trans>Nothing stood out. That isn't a guarantee, so read everything through before you send.</Trans>
				) : (
					<Plural value={toLookAt} one="# thing to look at. You decide." other="# things to look at. You decide." />
				)}
			</p>
			<ul data-stagger className="grid gap-2">
				{findings.map((finding) => {
					const copy = guideCopy(finding, i18n.locale);
					const title = copy.title;
					return (
						<li
							key={finding.rule}
							className={cn(
								"grid gap-1 rounded-xl border border-s-[3px] border-line bg-raised px-3.5 py-3 shadow-card dark:bg-surface",
								finding.level === "fix"
									? "border-s-danger-fill"
									: finding.level === "note"
										? "border-s-line-2"
										: "border-s-warn-mark",
							)}
						>
							<p className="text-[13px]/[18px] font-medium text-ink">
								<span
									className={cn(
										"me-2 inline-flex h-5 items-center rounded-full px-2 align-[1px] text-[11px]/[16px] font-semibold",
										finding.level === "fix" ? "bg-danger-soft text-danger-text" : "bg-sunken text-ink-2",
									)}
								>
									{guideLevelLabel(finding.level)}
								</span>
								{copy.title}
							</p>
							<p className="text-[13px]/[18px] break-words text-ink-2">{copy.body}</p>
							<p className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[12px]/[16px] text-ink-3">
								<span>{guideBasisLabel(finding.basis)}</span>
								{action(finding)}
								<Button
									variant="link"
									className="ms-auto h-auto p-0 text-[12px]/[16px]"
									disabled={busy}
									aria-label={t`Set aside: ${title}`}
									onClick={() => onDismiss(finding.rule)}
								>
									<Trans>Set aside</Trans>
								</Button>
							</p>
						</li>
					);
				})}
			</ul>
			{setAside > 0 && (
				<div className="grid gap-1.5">
					<Button
						variant="link"
						className="h-auto w-fit p-0 text-[12px]/[16px]"
						aria-expanded={showDismissed}
						onClick={() => setShowDismissed((value) => !value)}
					>
						<Plural value={setAside} one="# set aside" other="# set aside" />
					</Button>
					{showDismissed && (
						<ul className="grid gap-1">
							{dismissed.map((finding) => (
								<li key={finding.rule} className="flex items-center gap-3 text-[13px]/[18px] text-ink-3">
									<span className="min-w-0">{guideCopy(finding, i18n.locale).title}</span>
									<Button
										variant="link"
										className="ms-auto h-auto p-0 text-[12px]/[16px]"
										disabled={busy}
										onClick={() => onRestore(finding.rule)}
									>
										<Trans>Bring back</Trans>
									</Button>
								</li>
							))}
						</ul>
					)}
				</div>
			)}
		</section>
	);
}
