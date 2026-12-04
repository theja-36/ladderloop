import { useLingui } from "@lingui/react";
import { Trans, useLingui as useMacro } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@reactive-resume/ui/components/button";
import { SettingsIconTile, SettingsRow, SettingsSection } from "./section";
import { Doodle } from "@/components/art/doodle";
import { List } from "@/components/calm/list-row";
import { orpc } from "@/libs/orpc/client";

const categoryLabel = {
	light: <Trans>Short help: search words, suggestions, summaries</Trans>,
	standard: <Trans>Documents: reading files, tailoring, fit checks</Trans>,
	heavy: <Trans>Long work: coaching, practice, review</Trans>,
};

/** Credits by kind of work (D-054). They measure use, not money, and the server enforces them. */
function Credits() {
	const { i18n } = useLingui();
	const { t } = useMacro();
	const creditsLabel = t`Credits used`;
	const credits = useQuery(orpc.ai.credits.queryOptions({ input: {} }));
	if (credits.isPending) return null;
	if (credits.isError)
		return (
			<SettingsSection title={<Trans>AI credits</Trans>}>
				<p role="alert" className="text-sm text-danger-text">
					<Trans>Couldn't load your credits.</Trans>{" "}
					<Button variant="link" onClick={() => void credits.refetch()}>
						<Trans>Try again</Trans>
					</Button>
				</p>
			</SettingsSection>
		);
	const { allowance, used, resetsAt, categories } = credits.data;
	const resets = new Intl.DateTimeFormat(i18n.locale, { day: "numeric", month: "long", timeZone: "UTC" }).format(
		new Date(resetsAt),
	);
	const remaining = allowance === null ? null : Math.max(0, allowance - used);
	return (
		<SettingsSection title={<Trans>AI credits</Trans>}>
			<div className="relative grid gap-3 card p-4 sm:p-5">
				{/* The month's credits, kept in a jar. */}
				<Doodle name="jar" width={52} className="absolute end-4 top-3 max-sm:hidden" />
				<p data-testid="credit-summary" className="text-sm/6 text-ink-2 sm:pe-16">
					{allowance === null ? (
						<Trans>{used} credits used this month. No credit limit is set on this server.</Trans>
					) : (
						<Trans>
							{remaining} of {allowance} credits left. They reset on {resets} (UTC).
						</Trans>
					)}
				</p>
				{allowance !== null && (
					<div
						role="progressbar"
						aria-label={creditsLabel}
						aria-valuemin={0}
						aria-valuemax={allowance}
						aria-valuenow={Math.min(used, allowance)}
						className="h-2.5 overflow-hidden rounded-full bg-sunken sm:me-16"
					>
						<div
							className="h-full rounded-full bg-accent transition-[width] duration-(--d3) ease-(--ease) motion-safe:starting:w-0!"
							style={{ width: `${Math.min(100, (used / allowance) * 100)}%` }}
						/>
					</div>
				)}
				<dl className="grid divide-y divide-line">
					{categories.map((category) => (
						<div key={category.category} className="flex items-baseline justify-between gap-4 py-2 text-[13px]/[18px]">
							<dt className="min-w-0 text-ink-2">
								{categoryLabel[category.category]}
								<span className="block text-ink-3">
									<Trans>
										{category.weight} each · {category.requests} requests
									</Trans>
								</span>
							</dt>
							<dd className="font-semibold text-ink tabular-nums">{category.credits}</dd>
						</div>
					))}
				</dl>
				<p className="text-[12px]/[16px] text-ink-3">
					<Trans>Requests answered by a local model on this server use no credits. Credits are not money.</Trans>
				</p>
			</div>
		</SettingsSection>
	);
}

/**
 * The account's plan and what it allows, as the server decides it (D-027). Read-only: nothing on this page changes a
 * plan. Checkout is offered only when the server says it can start one; with no payment provider configured, which is
 * the default, the page says plainly that billing isn't set up and shows no way to buy.
 */
export function PlanSettings() {
	const { i18n } = useLingui();
	const status = useQuery(orpc.billing.status.queryOptions({ input: {} }));

	if (status.isPending)
		return (
			<SettingsSection title={<Trans>Plan</Trans>}>
				<p role="status" className="text-sm text-ink-3">
					<Trans>Loading your plan…</Trans>
				</p>
			</SettingsSection>
		);
	if (status.isError)
		return (
			<SettingsSection title={<Trans>Plan</Trans>}>
				<p role="alert" className="text-sm text-danger-text">
					<Trans>Couldn't load your plan.</Trans>{" "}
					<Button variant="link" onClick={() => void status.refetch()}>
						<Trans>Try again</Trans>
					</Button>
				</p>
			</SettingsSection>
		);

	const { plan, entitlements, subscription, configured, checkoutAvailable, aiRequestsThisWeek } = status.data;
	const allowance = entitlements.aiRequestsPerWeek;
	const subscriptionNote = subscription
		? {
				incomplete: <Trans>Waiting for payment to complete</Trans>,
				trialing: <Trans>In a trial</Trans>,
				active: <Trans>Active</Trans>,
				past_due: <Trans>Payment is overdue; your plan stays in force while the provider retries</Trans>,
				unpaid: <Trans>Unpaid; the standard plan applies</Trans>,
				canceled: <Trans>Canceled; the standard plan applies</Trans>,
			}[subscription.status]
		: null;

	return (
		<>
			<SettingsSection title={<Trans>Plan</Trans>}>
				<List>
					<SettingsRow
						leading={<SettingsIconTile icon="identification-card" />}
						title={<span data-testid="plan-name">{plan.label}</span>}
						description={
							entitlements.source === "subscription" ? (
								<Trans>From your subscription</Trans>
							) : (
								<Trans>The plan every account starts on</Trans>
							)
						}
					/>
					<SettingsRow
						leading={<SettingsIconTile icon="sparkle" />}
						title={<Trans>AI requests this week</Trans>}
						description={
							<span data-testid="plan-allowance">
								{allowance === 0 ? (
									<Trans>
										{aiRequestsThisWeek} used. No limit is set on this server. The week starts on Monday at 00:00 UTC.
									</Trans>
								) : (
									<Trans>
										{aiRequestsThisWeek} used of {allowance}. The week starts on Monday at 00:00 UTC.
									</Trans>
								)}
							</span>
						}
					/>
				</List>
			</SettingsSection>

			<Credits />

			<SettingsSection title={<Trans>Billing</Trans>}>
				<List>
					{subscription ? (
						<SettingsRow
							leading={<SettingsIconTile icon="calendar-dot" />}
							title={<span data-testid="billing-state">{subscriptionNote}</span>}
							description={
								subscription.currentPeriodEnd ? (
									<Trans>
										Current period ends{" "}
										{new Intl.DateTimeFormat(i18n.locale, { dateStyle: "medium" }).format(
											subscription.currentPeriodEnd,
										)}
										{subscription.cancelAtPeriodEnd ? " and it won't renew." : "."}
									</Trans>
								) : undefined
							}
						/>
					) : null}
					<SettingsRow
						leading={<SettingsIconTile icon="warning-circle" />}
						title={
							<span data-testid="billing-availability">
								{configured ? (
									checkoutAvailable ? (
										<Trans>Checkout is available</Trans>
									) : (
										<Trans>Checkout isn't available yet</Trans>
									)
								) : (
									<Trans>Billing isn't set up on this server</Trans>
								)}
							</span>
						}
						description={
							configured ? (
								<Trans>Plan changes arrive from the payment provider and are applied by the server.</Trans>
							) : (
								<Trans>Nothing can be bought here, and no payment details are collected.</Trans>
							)
						}
					/>
				</List>
			</SettingsSection>
		</>
	);
}
