import type { GuideNext } from "@reactive-resume/schema/guide";
import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { isolate } from "@reactive-resume/utils/string";
import { cn } from "@reactive-resume/utils/style";
import { guideBasisLabel, guideCopy } from "./copy";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

type Next = NonNullable<GuideNext["next"]>;

/** Plan's single suggestion. It never blocks the page: no answer, or an error, shows nothing. */
export function GuideNextStep() {
	const { t } = useLingui();
	const query = useQuery(orpc.guide.next.queryOptions({ input: {} }));
	const dismiss = useMutation({
		...orpc.guide.dismiss.mutationOptions(),
		onError: (error) => toastError(error, t`Couldn't save that. Try again.`),
	});
	const next = query.data?.next;
	if (!next) return null;
	return (
		<NextStepCard
			next={next}
			busy={dismiss.isPending}
			onDismiss={() => dismiss.mutate({ scope: next.application?.id ?? "account", rule: next.rule })}
		/>
	);
}

function NextStepLink({ next }: { next: Next }) {
	const className = cn(buttonVariants({ variant: "secondary", size: "sm" }));
	if (next.application)
		return (
			<Link
				to="/dashboard/applications/$applicationId/{-$tab}"
				params={{
					applicationId: next.application.id,
					tab: next.target === "fit" ? "fit" : next.target === "details" ? undefined : "apply",
				}}
				search={next.target === "details" ? { details: true } : {}}
				className={className}
			>
				<Trans>Open application</Trans>
			</Link>
		);
	if (next.target === "setup")
		return (
			<Link to="/dashboard/welcome" className={className}>
				<Trans>Set up search</Trans>
			</Link>
		);
	if (next.target === "documents")
		return (
			<Link to="/dashboard/documents/import" className={className}>
				<Trans>Add resume</Trans>
			</Link>
		);
	return (
		<Link to="/dashboard/discover" className={className}>
			<Trans>Open Discover</Trans>
		</Link>
	);
}

export function NextStepCard({ next, busy, onDismiss }: { next: Next; busy: boolean; onDismiss: () => void }) {
	const { i18n } = useLingui();
	const copy = guideCopy(next, i18n.locale);
	const company = next.application ? isolate(next.application.company) : null;
	const role = next.application ? isolate(next.application.role) : null;
	return (
		<section aria-labelledby="guide-next" className="mt-5 grid gap-2 rounded-xl border border-line bg-surface p-4">
			<p className="text-[12px]/[16px] font-medium text-ink-3">
				<Trans>Suggested next step</Trans>
				{company && ` · ${company} · ${role}`}
			</p>
			<h2 id="guide-next" className="text-base/6 font-medium text-ink">
				{copy.title}
			</h2>
			<p className="max-w-[70ch] text-sm/6 break-words text-ink-2">{copy.body}</p>
			<div className="flex flex-wrap items-center gap-3">
				<NextStepLink next={next} />
				<Button variant="link" className="text-[13px]" disabled={busy} onClick={onDismiss}>
					<Trans>Not now, set aside</Trans>
				</Button>
				<span className="text-[12px]/[16px] text-ink-3">{guideBasisLabel(next.basis)}</span>
			</div>
		</section>
	);
}
