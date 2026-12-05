import type { SponsorRegisterAdmin } from "@reactive-resume/schema/sponsors";
import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { Input } from "@reactive-resume/ui/components/input";
import { Label } from "@reactive-resume/ui/components/label";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { countryName } from "@reactive-resume/utils/region";
import { SettingsSection } from "./section";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

type Register = SponsorRegisterAdmin["registers"][number];
type Report = {
	dryRun: boolean;
	rowsRead: number;
	imported: number;
	duplicates: number;
	rejected: number;
	rejectedByReason: Record<string, number>;
	rejectedLines: { row: number; reason: string }[];
	skipped: number;
	skippedByReason: Record<string, number>;
	replaced: number;
	sample: string[];
};

const megabytes = (bytes: number) => `${Math.round(bytes / (1024 * 1024))} MB`;

const reasonsText = (reasons: Record<string, number>) =>
	Object.entries(reasons)
		.map(([reason, count]) => `${reason} (${count})`)
		.join(", ");

function ReportView({ report }: { report: Report }) {
	return (
		<div
			className="grid gap-1.5 rounded-xl border border-line p-3 text-[13px]/[18px] text-ink-2"
			data-testid="import-report"
		>
			<p className="font-medium text-ink">
				{report.dryRun ? (
					<Trans>Checked: nothing has changed yet.</Trans>
				) : (
					<Trans>Imported. The previous register was replaced.</Trans>
				)}
			</p>
			<p>
				{t`${report.rowsRead} rows read · ${report.imported} employer lines kept · ${report.duplicates} duplicates · ${report.rejected} malformed · ${report.skipped} not part of the register`}
			</p>
			<p>
				{report.dryRun
					? t`Importing it would replace ${report.replaced} lines held now.`
					: t`${report.replaced} earlier lines were replaced.`}
			</p>
			{report.rejected > 0 && (
				<p>
					{t`Malformed rows: ${reasonsText(report.rejectedByReason)}. First ones at rows ${report.rejectedLines.map((line) => line.row).join(", ")}.`}
				</p>
			)}
			{report.skipped > 0 && <p>{t`Not part of the register: ${reasonsText(report.skippedByReason)}.`}</p>}
			{report.sample.length > 0 && <p>{t`First employers read: ${report.sample.join("; ")}`}</p>}
		</div>
	);
}

function RegisterCard({ register, maxUploadBytes }: { register: Register; maxUploadBytes: number }) {
	const { i18n } = useLingui();
	const queryClient = useQueryClient();
	const refresh = () => queryClient.invalidateQueries({ queryKey: orpc.sponsors.admin.view.key() });
	const [file, setFile] = useState<File | null>(null);
	const [registerDate, setRegisterDate] = useState("");
	const [sourceUrl, setSourceUrl] = useState("");
	const [report, setReport] = useState<Report | null>(null);
	const run = useMutation({
		...orpc.sponsors.admin.import.mutationOptions(),
		onSuccess: async (result) => {
			setReport(result);
			if (!result.dryRun) await refresh();
		},
		onError: (error) => toastError(error, t`Couldn't read this file.`),
	});
	const remove = useMutation({
		...orpc.sponsors.admin.remove.mutationOptions(),
		onSuccess: () => refresh(),
		onError: (error) => toastError(error, t`Couldn't remove this register.`),
	});
	const tooLarge = file !== null && file.size > maxUploadBytes;
	const send = (dryRun: boolean) => {
		if (!file || tooLarge) return;
		run.mutate({
			market: register.market,
			file,
			dryRun,
			...(registerDate ? { registerDate } : {}),
			...(sourceUrl.trim() ? { sourceUrl: sourceUrl.trim() } : {}),
		});
	};
	const country = countryName(register.market, i18n.locale);
	return (
		<li className="grid gap-3 card p-4" data-testid={`register-${register.market}`}>
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div className="grid min-w-0 gap-1">
					<span className="text-sm font-medium text-ink">
						{country} · {register.registerName}
					</span>
					<span className="flex flex-wrap items-center gap-1.5">
						{register.held ? (
							<Badge variant="accent">
								<Trans>Imported</Trans>
							</Badge>
						) : (
							<Badge variant="neutral">
								<Trans>Not imported</Trans>
							</Badge>
						)}
					</span>
				</div>
				{register.held && (
					<Button
						size="sm"
						variant="ghost"
						disabled={remove.isPending}
						onClick={() => {
							if (
								window.confirm(
									t`Remove the ${country} register? Employer checks against it stop at once. You can import it again later.`,
								)
							)
								remove.mutate({ market: register.market });
						}}
					>
						<Trans>Remove</Trans>
					</Button>
				)}
			</div>
			<p className="text-[13px]/[18px] text-ink-3">
				{register.held
					? [
							t`${register.held.organisations} employers on ${register.held.lines} lines`,
							register.held.registerDate ? t`register dated ${register.held.registerDate}` : null,
							t`imported ${new Date(register.held.importedAt).toLocaleString()}`,
						]
							.filter(Boolean)
							.join(" · ")
					: t`Employer checks for ${country} say no register is imported.`}
			</p>
			<p className="text-[13px]/[18px] text-ink-2">
				{register.howTo}{" "}
				<a href={register.sourceUrl} target="_blank" rel="noreferrer" className="link [overflow-wrap:anywhere]">
					<Trans>Open the official page</Trans>
				</a>
			</p>
			<form
				className="grid gap-2"
				onSubmit={(event) => {
					event.preventDefault();
					send(true);
				}}
			>
				<div className="grid gap-2 sm:grid-cols-2">
					<div className="grid gap-1">
						<Label htmlFor={`file-${register.market}`} className="text-[13px] text-ink-3">
							<Trans>File as downloaded</Trans>
						</Label>
						<Input
							id={`file-${register.market}`}
							type="file"
							accept=".csv,.xlsx,.html,.htm,text/csv"
							onChange={(event) => {
								setFile(event.target.files?.[0] ?? null);
								setReport(null);
							}}
						/>
					</div>
					<div className="grid gap-1">
						<Label htmlFor={`date-${register.market}`} className="text-[13px] text-ink-3">
							<Trans>Date the publisher gave it (optional)</Trans>
						</Label>
						<Input
							id={`date-${register.market}`}
							type="date"
							value={registerDate}
							onChange={(event) => setRegisterDate(event.target.value)}
						/>
					</div>
				</div>
				<div className="grid gap-1">
					<Label htmlFor={`url-${register.market}`} className="text-[13px] text-ink-3">
						<Trans>Where you downloaded it (optional; the official page otherwise)</Trans>
					</Label>
					<Input
						id={`url-${register.market}`}
						value={sourceUrl}
						placeholder={register.sourceUrl}
						onChange={(event) => setSourceUrl(event.target.value)}
					/>
				</div>
				{tooLarge && (
					<p className="text-[13px]/[18px] text-warn-text">
						<Trans>
							This file is over {megabytes(maxUploadBytes)}. Save it as CSV and use the command-line import (pnpm
							db:import-sponsors) instead.
						</Trans>
					</p>
				)}
				<div className="flex flex-wrap gap-2">
					<Button type="submit" size="sm" variant="secondary" disabled={!file || tooLarge || run.isPending}>
						{run.isPending && run.variables?.dryRun ? <Trans>Checking…</Trans> : <Trans>Check file</Trans>}
					</Button>
					{report?.dryRun && report.imported > 0 && (
						<Button
							type="button"
							size="sm"
							disabled={run.isPending}
							onClick={() => {
								if (
									window.confirm(
										t`Replace the ${country} register with this file's ${report.imported} lines? People's employer checks use it straight away.`,
									)
								)
									send(false);
							}}
						>
							{run.isPending && !run.variables?.dryRun ? <Trans>Importing…</Trans> : <Trans>Import it</Trans>}
						</Button>
					)}
				</div>
			</form>
			{report && <ReportView report={report} />}
		</li>
	);
}

/** Operators only: the server refuses everyone else, and the page says so. */
export function RegistersSettings() {
	const { i18n } = useLingui();
	const view = useQuery({ ...orpc.sponsors.admin.view.queryOptions({ input: {} }), retry: false });
	if (view.isPending) return <CareerLoading />;
	if (view.isError) {
		if ((view.error as { code?: string })?.code === "FORBIDDEN")
			return (
				<p className="card p-5 text-sm/6 text-ink-2">
					<Trans>Only an operator account can manage sponsor registers.</Trans>
				</p>
			);
		return <CareerLoadError onRetry={() => void view.refetch()} />;
	}
	const { registers, imports, maxUploadBytes } = view.data;
	return (
		<div className="grid gap-8">
			<SettingsSection
				title={<Trans>Sponsor registers</Trans>}
				description={
					<Trans>
						{appName} checks employers against these official lists. Download each file from the official page, check it
						here, then import it. {appName} fetches nothing itself, and a listed employer is never a promise of
						sponsorship.
					</Trans>
				}
			>
				<ul className="grid gap-2.5">
					{registers.map((register) => (
						<RegisterCard key={register.market} register={register} maxUploadBytes={maxUploadBytes} />
					))}
				</ul>
			</SettingsSection>
			{imports.length > 0 && (
				<SettingsSection title={<Trans>Import history</Trans>}>
					<ul className="grid gap-2 card p-4 text-[13px]/[18px] text-ink-2" data-testid="register-imports">
						{imports.map((entry) => (
							<li key={entry.id}>
								<span className="font-medium text-ink">{countryName(entry.market, i18n.locale)}</span>
								{" · "}
								{t`${entry.imported} lines from ${entry.fileName ?? "a file"} by ${entry.importedByName} on ${new Date(entry.importedAt).toLocaleString()}`}
								{entry.rejected > 0 ? ` · ${t`${entry.rejected} malformed`}` : ""}
							</li>
						))}
					</ul>
				</SettingsSection>
			)}
		</div>
	);
}
