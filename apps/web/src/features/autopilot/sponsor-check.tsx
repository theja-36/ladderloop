import type { SponsorLookupResult } from "@reactive-resume/schema/sponsors";
import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Plural, Trans } from "@lingui/react/macro";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { sponsorTone, type SponsorTone } from "./logic";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

function ToneBadge({ tone }: { tone: SponsorTone }) {
	if (tone === "listed")
		return (
			<Badge variant="accent">
				<Icon name="check-circle" />
				<Trans>Listed on the register</Trans>
			</Badge>
		);
	if (tone === "possible")
		return (
			<Badge variant="warn">
				<Trans>Possible match: check</Trans>
			</Badge>
		);
	if (tone === "not-found")
		return (
			<Badge variant="neutral">
				<Trans>Not found</Trans>
			</Badge>
		);
	return (
		<Badge variant="neutral">
			<Trans>No register loaded yet</Trans>
		</Badge>
	);
}

/** The result of one lookup. The statement is the API's own wording; this adds a tone and the register's date. */
function LookupResult({ result }: { result: SponsorLookupResult }) {
	const tone = sponsorTone(result);
	return (
		<div className="grid gap-1.5 rounded-xl border-[1.5px] border-outline bg-sunken p-3" data-testid="sponsor-result">
			<div className="flex flex-wrap items-center gap-2">
				<ToneBadge tone={tone} />
				{result.registerName && (
					<span className="text-[13px]/[18px] text-ink-3">
						{result.registerDate ? t`${result.registerName}, ${result.registerDate}` : result.registerName}
					</span>
				)}
			</div>
			<p className="text-sm/5 text-ink-2">{result.statement}</p>
			{result.entries.length > 0 && (
				<ul className="grid gap-0.5 text-[13px]/[18px] text-ink-2">
					{result.entries.map((entry, index) => (
						<li key={`${entry.organisation}${entry.route ?? ""}${index}`} className="[overflow-wrap:anywhere]">
							{[entry.organisation, entry.route, entry.town, entry.rating ? t`rating ${entry.rating}` : null]
								.filter(Boolean)
								.join(" · ")}
						</li>
					))}
				</ul>
			)}
			{result.sourceUrl && (
				<a
					href={result.sourceUrl}
					target="_blank"
					rel="noopener noreferrer"
					className="w-fit text-[13px] text-accent-text underline-offset-2 hover:underline"
				>
					{t`Open the register`}
				</a>
			)}
		</div>
	);
}

/**
 * "Check employer": looks one company name up on the imported register. A listed employer is evidence that a licence
 * exists, never that this role can be sponsored, and an absent one is not a refusal.
 */
export function EmployerRegisterCheck({
	company,
	country,
	sentence,
}: {
	company: string;
	/** ISO country of the listing; the API defaults to GB, the only register imported so far. */
	country?: string | null;
	/** `explanation.sponsorRegister`: what the register already said when the listing was loaded. */
	sentence?: string | null;
}) {
	const lookup = useMutation({
		...orpc.sponsors.lookup.mutationOptions(),
		onError: (error) => toastError(error, t`Couldn't check the register. Try again.`),
	});
	const code = country && /^[A-Z]{2}$/.test(country) ? country : undefined;
	return (
		<div className="grid gap-2">
			{sentence && <p className="text-sm/5 text-ink-2">{sentence}</p>}
			<div className="flex flex-wrap items-center gap-2">
				<Button
					variant="secondary"
					size="sm"
					loading={lookup.isPending}
					onClick={() => lookup.mutate({ company, ...(code ? { country: code } : {}) })}
				>
					<Icon name="magnifying-glass" />
					<Trans>Check employer</Trans>
				</Button>
				<span className="text-[13px]/[18px] text-ink-3">
					<Trans>Looks up {company} by name on the register we hold.</Trans>
				</span>
			</div>
			<div aria-live="polite">{lookup.data && <LookupResult result={lookup.data} />}</div>
			{lookup.isError && (
				<p role="alert" className="text-[13px]/[18px] text-danger-text">
					<Trans>The check didn't finish. Nothing was changed.</Trans>
				</p>
			)}
		</div>
	);
}

/** Which registers are loaded and how current they are. Honest when none is: the owner imports the real file. */
export function SponsorRegisterStatus({ heading = true }: { heading?: boolean }) {
	const { i18n } = useLingui();
	const registers = useQuery(orpc.sponsors.registers.queryOptions({ input: {} }));
	return (
		<section className="grid gap-1.5" aria-label={heading ? undefined : t`Sponsor registers`}>
			{heading && (
				<h3 className="font-semibold text-ink">
					<Trans>Sponsor registers</Trans>
				</h3>
			)}
			{registers.isPending ? (
				<p className="text-[13px]/[18px] text-ink-3">
					<Trans>Checking which registers are loaded…</Trans>
				</p>
			) : registers.isError ? (
				<p role="alert" className="text-[13px]/[18px] text-ink-2">
					<Trans>Couldn't read the register status.</Trans>{" "}
					<button type="button" className="underline" onClick={() => void registers.refetch()}>
						<Trans>Try again</Trans>
					</button>
				</p>
			) : registers.data.length === 0 ? (
				<p className="text-ink-2">
					<Trans>No register loaded yet. Until one is, "employer on a register" is unknown, never a no.</Trans>
				</p>
			) : (
				<ul className="grid gap-1.5">
					{registers.data.map((register) => (
						<li key={`${register.country}${register.registerName}`} className="grid gap-0.5 text-ink-2">
							<span className="font-medium text-ink">{register.registerName}</span>
							<span className="text-[13px]/[18px] text-ink-3">
								{register.registerDate ? t`Register dated ${register.registerDate}` : t`Register date not stated`}
								{" · "}
								<Plural value={register.organisations} one="# employer" other="# employers" />
								{" · "}
								<Plural value={register.lines} one="# line" other="# lines" />
								{" · "}
								{t`loaded ${new Date(register.importedAt).toLocaleDateString(i18n.locale)}`}
							</span>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
