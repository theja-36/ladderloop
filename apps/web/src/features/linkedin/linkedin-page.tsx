import type { ReactNode } from "react";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { Badge } from "@reactive-resume/ui/components/badge";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { LinkedInCoach } from "./coach";
import { ProfileTextPanel } from "./profile-text-panel";
import { PageHeader, Page, PageBody } from "@/components/calm/page";
import { SectionHeading } from "@/components/calm/section-heading";

type Row = { what: ReactNode; status: "works" | "later" | "no" | "never"; note: ReactNode };

function StatusBadge({ status }: { status: Row["status"] }) {
	if (status === "works")
		return (
			<Badge variant="accent">
				<Trans>Works today</Trans>
			</Badge>
		);
	if (status === "later")
		return (
			<Badge variant="info">
				<Trans>Needs approval</Trans>
			</Badge>
		);
	if (status === "no")
		return (
			<Badge variant="neutral">
				<Trans>Not available</Trans>
			</Badge>
		);
	return (
		<Badge variant="danger">
			<Trans>Never</Trans>
		</Badge>
	);
}

/**
 * What lol can and cannot do with LinkedIn, from LinkedIn's own published documentation and User Agreement
 * (docs/product-v2/research.md section 3). There is no connector, so this page is a statement, not a settings screen.
 */
export function LinkedInPage() {
	const rows: Row[] = [
		{
			what: <Trans>Check your resume against your LinkedIn</Trans>,
			status: "works",
			note: (
				<Trans>
					Give {appName} your LinkedIn export or text you copied, and it lists where it differs from a resume of yours.
					It is read in your browser, never stored, and nothing is changed on either side.{" "}
					<Link
						to="/dashboard/career/linkedin-check"
						className="font-medium text-accent-text underline-offset-2 hover:underline"
					>
						Compare now
					</Link>
				</Trans>
			),
		},
		{
			what: <Trans>Import your own LinkedIn data export</Trans>,
			status: "works",
			note: (
				<Trans>
					You download your export from LinkedIn and give it to {appName}. You review every parsed field before anything
					is saved.{" "}
					<Link
						to="/dashboard/documents/import"
						className="font-medium text-accent-text underline-offset-2 hover:underline"
					>
						Import a resume or export
					</Link>
				</Trans>
			),
		},
		{
			what: <Trans>Analyse a job description you paste in</Trans>,
			status: "works",
			note: (
				<Trans>
					Copy a posting from any site into an application. {appName} compares it with your confirmed facts and keeps
					the original link with the application.
				</Trans>
			),
		},
		{
			what: <Trans>Draft profile text and connection notes for you to copy</Trans>,
			status: "works",
			note: (
				<Trans>
					Built above from your resume, without AI. {appName} never posts to LinkedIn and never messages anyone for you.
				</Trans>
			),
		},
		{
			what: <Trans>Sign in with LinkedIn</Trans>,
			status: "no",
			note: (
				<Trans>
					LinkedIn offers it for sign-in only. It does not give access to jobs, your profile history or messages, so it
					would not improve this product. Not built.
				</Trans>
			),
		},
		{
			what: <Trans>Import your data automatically (EU, EEA and Switzerland)</Trans>,
			status: "no",
			note: (
				<Trans>
					LinkedIn's data portability programme is approval-based and limited to those regions. Not built. You can still
					export your own data and import the file.
				</Trans>
			),
		},
		{
			what: <Trans>Search or read LinkedIn jobs</Trans>,
			status: "no",
			note: (
				<Trans>
					LinkedIn's job APIs are for employers and applicant-tracking vendors to post jobs, not for apps to read them.
					There is no way for {appName} to list LinkedIn jobs, so it doesn't pretend to.
				</Trans>
			),
		},
		{
			what: <Trans>Apply to LinkedIn jobs for you</Trans>,
			status: "no",
			note: (
				<Trans>
					"Apply with LinkedIn" is a button on an employer's own site, and LinkedIn says it is not accepting new
					partners. It is not an auto-apply service.
				</Trans>
			),
		},
		{
			what: <Trans>Scrape LinkedIn, use bots or browser add-ons, or reuse your login or cookies</Trans>,
			status: "never",
			note: (
				<Trans>
					LinkedIn's User Agreement forbids it and it could put your account at risk. {appName} never asks for your
					LinkedIn password, session or cookies.
				</Trans>
			),
		},
	];
	return (
		<Page>
			<PageBody>
				<PageHeader
					title={<Trans>LinkedIn coach</Trans>}
					subtitle={<Trans>Check your profile, tighten it, and keep it in step with your resume.</Trans>}
				/>
				<p className="max-w-prose pt-4 text-[15px]/[22px] text-ink-2">
					<Trans>
						{appName} is not connected to LinkedIn. You give it your profile text or the data export you downloaded; it
						never logs in, reads, posts or messages anyone for you. Everything below is for you to read and copy across
						yourself, and the capabilities list at the end says where the limits are.
					</Trans>
				</p>
				<LinkedInCoach />
				<ProfileTextPanel />
				<SectionHeading first={false}>
					<Trans>Capabilities</Trans>
				</SectionHeading>
				<ul data-stagger className="grid gap-0 card px-4" aria-label={t`LinkedIn capabilities`}>
					{rows.map((row, index) => (
						<li
							key={index}
							className="grid gap-1 border-b border-line py-3 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-x-4"
						>
							<div className="min-w-0">
								<p className="text-[15px]/[22px] font-medium text-ink">{row.what}</p>
								<p className="pt-0.5 text-[13px]/[18px] text-ink-3">{row.note}</p>
							</div>
							<div className="sm:pt-0.5">
								<StatusBadge status={row.status} />
							</div>
						</li>
					))}
				</ul>
				<p className="max-w-prose pt-6 text-[13px]/[18px] text-ink-3">
					<Trans>
						Based on LinkedIn's published developer documentation and User Agreement, read on 19 November 2026. These
						terms can change, and a lawyer has not reviewed this summary.
					</Trans>
				</p>
			</PageBody>
		</Page>
	);
}
