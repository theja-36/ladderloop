import type { CareerStageHint, CoachContext, LinkedInProfile } from "@reactive-resume/resume/linkedin-coach";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { Trans } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useMemo, useState } from "react";
import { scoreLinkedInProfile } from "@reactive-resume/resume/linkedin-coach";
import { isoWeekKey, weeklyTodos } from "@reactive-resume/resume/linkedin-coach-plans";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { ConsistencyPanel } from "./coach-consistency";
import { KeywordsPanel, MarketNotesPanel, TemplatesPanel, stageOptions } from "./coach-guides";
import { ProfileEditor, ProfileSourceForm, type LoadedProfile } from "./coach-profile";
import { ProposalsPanel } from "./coach-proposals";
import { ScoresPanel } from "./coach-scores";
import { TodosPanel } from "./coach-todos";
import { SectionHeading } from "@/components/calm/section-heading";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { orpc } from "@/libs/orpc/client";

/**
 * The LinkedIn coach (D-078). The person gives lol their LinkedIn text, in this tab only; lol scores it, proposes
 * rewrites they accept or reject one by one, checks it against a resume, and sets a small list for the week. It never
 * logs in to LinkedIn, reads it, posts, or messages anyone. Everything it shows is for the person to copy across.
 */
export function LinkedInCoach() {
	const stageId = useId();
	const resumeSelectId = useId();
	const resumes = useQuery(orpc.resume.list.queryOptions());
	const direction = useQuery(orpc.linkedin.context.queryOptions({ input: {} }));
	const saved = useQuery(orpc.applicationProfile.get.queryOptions());
	const [loaded, setLoaded] = useState<LoadedProfile | null>(null);
	const [chosenResume, setChosenResume] = useState("");
	const [stage, setStage] = useState<CareerStageHint>("early");
	const resumeId = chosenResume || resumes.data?.[0]?.id || "";
	const resume = useQuery({
		...orpc.resume.getById.queryOptions({ input: { id: resumeId } }),
		enabled: Boolean(resumeId),
	});
	const resumeData = (resume.data as { data: ResumeData } | undefined)?.data;
	const savedUrl = saved.data?.data.links.find((link) => link.label === "LinkedIn")?.url ?? "";

	const context: CoachContext = useMemo(
		() => ({
			targetRoles: direction.data?.targetRoles ?? [],
			locations: direction.data?.locations ?? [],
			keywords: direction.data?.keywords.map((entry) => entry.term) ?? [],
			stage,
		}),
		[direction.data, stage],
	);
	const profile = loaded?.profile ?? null;
	const scores = useMemo(() => (profile ? scoreLinkedInProfile(profile, context) : null), [profile, context]);
	const [now] = useState(() => new Date());
	const week = isoWeekKey(now);
	const todos = useMemo(
		() =>
			profile && scores
				? weeklyTodos({ scores, profile, context, ...(resumeData ? { resume: resumeData } : {}), now })
				: [],
		[profile, scores, context, resumeData, now],
	);
	const edit = (next: LinkedInProfile) => setLoaded((current) => (current ? { ...current, profile: next } : current));

	if (resumes.isPending || direction.isPending) return <CareerLoading />;
	if (resumes.isError || direction.isError)
		return (
			<CareerLoadError
				onRetry={() => {
					void resumes.refetch();
					void direction.refetch();
				}}
			/>
		);

	return (
		<>
			<SectionHeading first={false}>
				<Trans>Your profile</Trans>
			</SectionHeading>
			<div className="grid max-w-prose gap-4">
				<div className="grid gap-4 sm:grid-cols-2">
					<div className="grid gap-1.5">
						<label htmlFor={stageId} className="text-sm font-medium text-ink">
							<Trans>Where you are</Trans>
						</label>
						<NativeSelect
							id={stageId}
							value={stage}
							onChange={(event) => setStage(event.target.value as CareerStageHint)}
						>
							{stageOptions().map((option) => (
								<option key={option.value} value={option.value}>
									{option.label}
								</option>
							))}
						</NativeSelect>
					</div>
					<div className="grid gap-1.5">
						<label htmlFor={resumeSelectId} className="text-sm font-medium text-ink">
							<Trans>Resume to compare with and build from</Trans>
						</label>
						{resumes.data.length === 0 ? (
							<p className="text-sm text-ink-2">
								<Trans>You don't have a resume yet.</Trans>{" "}
								<Link to="/dashboard/resumes" className="font-medium text-accent-text underline underline-offset-2">
									<Trans>Go to resumes</Trans>
								</Link>
							</p>
						) : (
							<NativeSelect
								id={resumeSelectId}
								value={resumeId}
								onChange={(event) => setChosenResume(event.target.value)}
							>
								{resumes.data.map((entry) => (
									<option key={entry.id} value={entry.id}>
										{entry.name}
									</option>
								))}
							</NativeSelect>
						)}
					</div>
				</div>
				{context.targetRoles.length === 0 && (
					<p className="text-[13px]/[19px] text-ink-2">
						<Trans>You haven't saved a target role, so the headline and About are not checked against one.</Trans>{" "}
						<Link
							to="/dashboard/settings/job-search"
							className="font-medium text-accent-text underline underline-offset-2"
						>
							<Trans>Add one</Trans>
						</Link>
					</p>
				)}
				{loaded ? (
					<ProfileEditor profile={loaded.profile} onChange={edit} onReset={() => setLoaded(null)} />
				) : (
					<ProfileSourceForm customUrl={savedUrl} onLoad={setLoaded} />
				)}
			</div>

			{scores && profile && (
				<>
					<SectionHeading note={<Trans>Week {week}</Trans>}>
						<Trans>This week</Trans>
					</SectionHeading>
					<div className="max-w-prose">
						<TodosPanel key={week} todos={todos} week={week} />
					</div>
					<SectionHeading>
						<Trans>How your profile reads</Trans>
					</SectionHeading>
					<ScoresPanel scores={scores} />
					<SectionHeading>
						<Trans>Suggested rewrites</Trans>
					</SectionHeading>
					<div className="max-w-prose">
						<ProposalsPanel profile={profile} resume={resumeData} resumeId={resumeId} context={context} stage={stage} />
					</div>
					<SectionHeading>
						<Trans>Does it match your resume?</Trans>
					</SectionHeading>
					<div className="max-w-prose">
						{resume.isPending && resumeId ? (
							<CareerLoading />
						) : resume.isError ? (
							<CareerLoadError onRetry={() => void resume.refetch()} />
						) : resumeData ? (
							<ConsistencyPanel
								profile={profile}
								resume={resumeData}
								resumeId={resumeId}
								source={loaded?.source ?? "pasted-text"}
							/>
						) : (
							<p className="text-sm text-ink-2">
								<Trans>Choose a resume to compare with.</Trans>
							</p>
						)}
					</div>
				</>
			)}

			<SectionHeading>
				<Trans>Words from your saved postings</Trans>
			</SectionHeading>
			{direction.data && <KeywordsPanel context={direction.data} profile={profile} resume={resumeData} />}
			<SectionHeading>
				<Trans>Headline and About templates</Trans>
			</SectionHeading>
			<div className="max-w-prose">
				<TemplatesPanel stage={stage} resume={resumeData} context={context} />
			</div>
			<SectionHeading>
				<Trans>Tone for the country you aim at</Trans>
			</SectionHeading>
			<div className="max-w-prose">
				<MarketNotesPanel countries={direction.data?.countries ?? []} />
			</div>
			{!scores && (
				<p className="max-w-prose pt-6 text-sm text-ink-2">
					<Trans>Add your LinkedIn text above to see your scores, rewrites and this week's steps.</Trans>
				</p>
			)}
		</>
	);
}
