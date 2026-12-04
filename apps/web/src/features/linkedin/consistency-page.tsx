import type { ConsistencyFinding, ConsistencyReport, ProfileSource } from "@reactive-resume/resume/profile-consistency";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { EmptyState } from "@reactive-resume/ui/components/empty-state";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { Doodle } from "@/components/art/doodle";
import { Page, PageBody, PageHeader } from "@/components/calm/page";
import { SectionHeading } from "@/components/calm/section-heading";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { getReadableErrorMessage } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

const kindLabel = (kind: ConsistencyFinding["kind"]) =>
	({
		differs: t`Differs`,
		"only-on-resume": t`Only on your resume`,
		"only-on-profile": t`Only on your LinkedIn`,
		note: t`Note`,
	})[kind];

const areaLabel = (area: ConsistencyFinding["area"]) =>
	({
		name: t`Name`,
		headline: t`Headline`,
		experience: t`Experience`,
		education: t`Education`,
		skills: t`Skills`,
	})[area];

function Finding({ finding, resumeId }: { finding: ConsistencyFinding; resumeId: string }) {
	return (
		<li className="grid gap-2 card p-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<span className="font-medium text-ink">{finding.subject}</span>
				<span className="flex gap-1.5">
					<Badge variant="neutral">{areaLabel(finding.area)}</Badge>
					<Badge variant={finding.kind === "differs" ? "info" : "neutral"}>{kindLabel(finding.kind)}</Badge>
				</span>
			</div>
			<dl className="grid gap-2 text-[13px]/[18px] sm:grid-cols-2">
				<div>
					<dt className="text-ink-3">
						<Trans>Your resume says</Trans>
					</dt>
					<dd className="text-ink-2">{finding.resume ?? t`Nothing`}</dd>
				</div>
				<div>
					<dt className="text-ink-3">
						<Trans>Your LinkedIn says</Trans>
					</dt>
					<dd className="text-ink-2">{finding.profile ?? t`Nothing`}</dd>
				</div>
			</dl>
			<p className="text-[13px]/[18px] text-ink-2">{finding.detail}</p>
			{finding.area !== "headline" && finding.kind !== "only-on-profile" && (
				<Link
					to="/builder/$resumeId"
					params={{ resumeId }}
					className="w-fit text-[13px] font-medium text-accent-text underline-offset-2 hover:underline"
				>
					<Trans>Open this resume</Trans>
				</Link>
			)}
		</li>
	);
}

function Report({ report, resumeId }: { report: ConsistencyReport; resumeId: string }) {
	return (
		<section className="grid gap-4" aria-labelledby="consistency-results">
			<SectionHeading id="consistency-results">
				<Trans>What we found</Trans>
			</SectionHeading>
			<p className="text-sm/5 text-ink-2" role="status">
				{report.findings.length === 0 ? (
					<Trans>
						Nothing to flag in what we compared. {report.agreed.experience} experience entries and{" "}
						{report.agreed.education} education entries agree.
					</Trans>
				) : (
					<Trans>
						{report.findings.length} things to look at. {report.agreed.experience} experience entries and{" "}
						{report.agreed.education} education entries agree.
					</Trans>
				)}
			</p>
			{report.findings.length > 0 && (
				<ul data-stagger className="grid gap-3">
					{report.findings.map((finding) => (
						<Finding key={finding.id} finding={finding} resumeId={resumeId} />
					))}
				</ul>
			)}
			{report.notCompared.length > 0 && (
				<div className="grid gap-1">
					<h3 className="text-sm font-semibold text-ink">
						<Trans>Not compared</Trans>
					</h3>
					<ul className="list-disc ps-5 text-[13px]/[18px] text-ink-2">
						{report.notCompared.map((line) => (
							<li key={line}>{line}</li>
						))}
					</ul>
				</div>
			)}
			<div className="grid gap-1">
				<h3 className="text-sm font-semibold text-ink">
					<Trans>What this can't tell you</Trans>
				</h3>
				<ul className="list-disc ps-5 text-[13px]/[18px] text-ink-3">
					{report.limits.map((line) => (
						<li key={line}>{line}</li>
					))}
				</ul>
				<p className="text-[11px] text-ink-3">
					{report.rubric.id} v{report.rubric.version}
				</p>
			</div>
		</section>
	);
}

/**
 * Compares one of the person's resumes with a LinkedIn profile they provide: the export they downloaded, or text they
 * pasted. It all happens in the browser; the LinkedIn data is not uploaded or stored, nothing is read from LinkedIn,
 * and neither the resume nor the profile is changed.
 */
export function ConsistencyPage() {
	const resumes = useQuery(orpc.resume.list.queryOptions());
	const [resumeId, setResumeId] = useState("");
	const [pasted, setPasted] = useState("");
	const [file, setFile] = useState<File | null>(null);
	const [report, setReport] = useState<{ report: ConsistencyReport; resumeId: string } | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const fileId = useId();
	const textId = useId();
	const resumeSelectId = useId();

	const run = async () => {
		setError(null);
		setReport(null);
		setBusy(true);
		try {
			const chosen = resumeId || resumes.data?.[0]?.id;
			if (!chosen) throw new Error(t`Choose a resume first.`);
			const stored = (await orpc.resume.getById.call({ id: chosen })) as { data: ResumeData };
			const { compareResumeWithProfile } = await import("@reactive-resume/resume/profile-consistency");
			let profile: ResumeData;
			let source: ProfileSource;
			if (file) {
				const { parseLinkedInExport } = await import("@reactive-resume/import/linkedin");
				profile = parseLinkedInExport(new Uint8Array(await file.arrayBuffer()));
				source = "linkedin-export";
			} else if (pasted.trim()) {
				const { parseResumeText } = await import("@reactive-resume/import/plain-text");
				profile = parseResumeText(pasted);
				source = "pasted-text";
			} else throw new Error(t`Add your LinkedIn export or paste your profile text first.`);
			setReport({ report: compareResumeWithProfile(stored.data, profile, source), resumeId: chosen });
		} catch (caught) {
			setError(getReadableErrorMessage(caught, t`Couldn't read that. Check the file or text and try again.`));
		} finally {
			setBusy(false);
		}
	};

	return (
		<Page>
			<PageBody>
				<PageHeader
					title={<Trans>Check your resume against your LinkedIn</Trans>}
					subtitle={<Trans>Spot differences before an employer does. Nothing is changed.</Trans>}
				/>
				<div className="grid max-w-prose gap-4 pt-4">
					<p className="text-[15px]/[22px] text-ink-2">
						<Trans>
							You give {appName} your LinkedIn information yourself: the data export you downloaded, or text you copied
							from your profile. It is read in your browser, not uploaded or stored, and {appName} never reads LinkedIn
							or changes your profile.
						</Trans>
					</p>
					{resumes.isPending ? (
						<CareerLoading />
					) : resumes.isError ? (
						<CareerLoadError onRetry={() => void resumes.refetch()} />
					) : resumes.data.length === 0 ? (
						<EmptyState
							art={<Doodle name="magnifier" width={96} />}
							title={<Trans>You don't have a resume yet. Create or import one first.</Trans>}
							action={
								<Link to="/dashboard/resumes" className={buttonVariants({ variant: "secondary" })}>
									<Trans>Go to resumes</Trans>
								</Link>
							}
						/>
					) : (
						<form
							className="grid gap-4"
							onSubmit={(event) => {
								event.preventDefault();
								void run();
							}}
						>
							<div className="grid gap-1.5">
								<label htmlFor={resumeSelectId} className="text-sm font-medium text-ink">
									<Trans>Resume</Trans>
								</label>
								<NativeSelect
									id={resumeSelectId}
									value={resumeId}
									onChange={(event) => setResumeId(event.target.value)}
								>
									{resumes.data.map((resume) => (
										<option key={resume.id} value={resume.id}>
											{resume.name}
										</option>
									))}
								</NativeSelect>
							</div>
							<div className="grid gap-1.5">
								<label htmlFor={fileId} className="text-sm font-medium text-ink">
									<Trans>LinkedIn data export (.zip)</Trans>
								</label>
								<input
									id={fileId}
									type="file"
									accept=".zip,application/zip"
									onChange={(event) => setFile(event.target.files?.[0] ?? null)}
									className="text-sm text-ink-2"
								/>
								<p className="text-[13px]/[18px] text-ink-3">
									<Trans>
										On LinkedIn: Settings, Data privacy, Get a copy of your data. Positions, Education and Skills are
										what's read.
									</Trans>
								</p>
							</div>
							<div className="grid gap-1.5">
								<label htmlFor={textId} className="text-sm font-medium text-ink">
									<Trans>Or paste your profile text</Trans>
								</label>
								<Textarea
									id={textId}
									value={pasted}
									onChange={(event) => setPasted(event.target.value)}
									rows={6}
									placeholder={t`Experience, education and skills as they appear on your profile`}
								/>
							</div>
							<Button type="submit" disabled={busy} className="w-fit">
								{busy ? <Trans>Comparing…</Trans> : <Trans>Compare</Trans>}
							</Button>
							{error && (
								<p role="alert" className="text-sm text-danger-text">
									{error}
								</p>
							)}
						</form>
					)}
					{report && <Report report={report.report} resumeId={report.resumeId} />}
				</div>
			</PageBody>
		</Page>
	);
}
