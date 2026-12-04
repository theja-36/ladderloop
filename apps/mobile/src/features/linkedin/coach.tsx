import type { CareerStageHint, CoachContext, LinkedInProfile } from "@reactive-resume/resume/linkedin-coach";
import type { CoachProposal } from "@reactive-resume/resume/linkedin-coach-plans";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { t } from "@lingui/core/macro";
import { useMutation, useQuery } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { emptyLinkedInProfile, scoreLinkedInProfile } from "@reactive-resume/resume/linkedin-coach";
import { localProposals } from "@reactive-resume/resume/linkedin-coach-plans";
import { checkReason, questionText, sectionName, whyProposal } from "./coach-text";
import { client } from "@/api/client";
import { useDataBackend } from "@/data";
import { ResourceState } from "@/features/career/shared";
import { Badge, Button, Card, Chip, PushScreen, SectionHeading, Text, TextField, showToast } from "@/ui";

/**
 * The LinkedIn coach on the phone (D-078). The person types or pastes their own headline, About and skills; the coach
 * scores them, proposes rewrites built from their resume, and, if they ask, from their AI model. Nothing is read from
 * LinkedIn, saved, posted or sent: every suggestion is copied across by the person. Experience entries and the data
 * export are handled on the web.
 */
export function LinkedInCoachScreen() {
	const { backend, scope } = useDataBackend();
	const available = backend.kind === "real" && scope !== null;
	if (!available)
		return (
			<PushScreen title={t`LinkedIn coach`}>
				<View style={{ padding: 24 }}>
					<Card>
						<Text variant="body">{t`The coach works with a signed-in account and one of your resumes. Sign in to use it.`}</Text>
					</Card>
				</View>
			</PushScreen>
		);
	return <Coach scope={scope} />;
}

const stages = (): { value: CareerStageHint; label: string }[] => [
	{ value: "student", label: t`Student` },
	{ value: "early", label: t`Early career` },
	{ value: "switcher", label: t`Changing field` },
	{ value: "experienced", label: t`Experienced` },
];

function Coach({ scope }: { scope: string }) {
	const context = { context: { scope } };
	const direction = useQuery({
		queryKey: [scope, "linkedin", "context"],
		queryFn: () => client.linkedin.context({}, context),
	});
	const resumes = useQuery({
		queryKey: [scope, "linkedin", "resumes"],
		queryFn: () => client.resume.list({}, context),
	});
	const [chosen, setChosen] = useState("");
	const resumeId = chosen || resumes.data?.[0]?.id || "";
	const resume = useQuery({
		queryKey: [scope, "linkedin", "resume", resumeId],
		queryFn: () => client.resume.getById({ id: resumeId }, context),
		enabled: Boolean(resumeId),
	});
	const resumeData = (resume.data as { data: ResumeData } | undefined)?.data;

	const [stage, setStage] = useState<CareerStageHint>("early");
	const [headline, setHeadline] = useState("");
	const [about, setAbout] = useState("");
	const [skills, setSkills] = useState("");
	const [checked, setChecked] = useState(false);

	const profile: LinkedInProfile = useMemo(
		() => ({
			...emptyLinkedInProfile(),
			headline: headline.trim(),
			about: about.trim(),
			skills: skills
				.split(/[,\n]/)
				.map((skill) => skill.trim())
				.filter(Boolean),
		}),
		[headline, about, skills],
	);
	const coachContext: CoachContext = useMemo(
		() => ({
			targetRoles: direction.data?.targetRoles ?? [],
			locations: direction.data?.locations ?? [],
			keywords: direction.data?.keywords.map((entry) => entry.term) ?? [],
			stage,
		}),
		[direction.data, stage],
	);
	const scores = useMemo(
		() => (checked ? scoreLinkedInProfile(profile, coachContext) : null),
		[checked, profile, coachContext],
	);
	const local = useMemo(
		() =>
			checked && resumeData
				? localProposals(profile, resumeData, coachContext).filter((proposal) =>
						["headline", "about", "skills"].includes(proposal.section),
					)
				: [],
		[checked, profile, resumeData, coachContext],
	);
	const [ai, setAi] = useState<CoachProposal[]>([]);
	const ask = useMutation({
		mutationFn: (section: "headline" | "about") =>
			client.linkedin.rewrite({ profile, section, ...(resumeId ? { resumeId } : {}), stage, useAi: true }, context),
		onSuccess: (result) => {
			const fresh = result.proposals.filter((proposal) => proposal.source === "ai") as CoachProposal[];
			if (!result.usedAi)
				showToast({
					message:
						result.aiSkipped === "no-provider"
							? t`No AI model is set up. Add one in Settings → AI.`
							: t`Your AI model didn't answer. Your other suggestions are unchanged.`,
				});
			setAi((current) => [...fresh, ...current.filter((proposal) => !fresh.some((next) => next.id === proposal.id))]);
		},
		onError: () => showToast({ message: t`Couldn't ask your AI model. Your other suggestions are unchanged.` }),
	});

	return (
		<PushScreen
			title={t`LinkedIn coach`}
			subtitle={t`Paste your own profile text. Nothing is read from LinkedIn or posted there.`}
		>
			<ResourceState
				pending={direction.isPending || resumes.isPending}
				error={direction.isError || resumes.isError}
				retry={() => void Promise.all([direction.refetch(), resumes.refetch()])}
			>
				<SectionHeading title={t`Where you are`} first />
				<View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 24 }}>
					{stages().map((option) => (
						<Chip
							key={option.value}
							label={option.label}
							on={stage === option.value}
							onPress={() => setStage(option.value)}
						/>
					))}
				</View>
				{(resumes.data?.length ?? 0) > 1 && (
					<>
						<SectionHeading title={t`Resume to build from`} />
						<View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 24 }}>
							{resumes.data?.map((entry) => (
								<Chip
									key={entry.id}
									label={entry.name}
									on={entry.id === resumeId}
									onPress={() => setChosen(entry.id)}
								/>
							))}
						</View>
					</>
				)}
				{resumes.data?.length === 0 && (
					<Text variant="small" color="ink2" style={{ paddingHorizontal: 24, paddingTop: 8 }}>
						{t`You don't have a resume yet, so the coach can score your text but not suggest rewrites from it.`}
					</Text>
				)}
				{coachContext.targetRoles.length === 0 && (
					<Text variant="small" color="ink2" style={{ paddingHorizontal: 24, paddingTop: 8 }}>
						{t`You haven't saved a target role, so the headline and About are not checked against one.`}
					</Text>
				)}

				<SectionHeading title={t`Your profile`} />
				<View style={{ paddingHorizontal: 24, gap: 12 }}>
					<TextField label={t`Headline`} value={headline} onChangeText={setHeadline} maxLength={220} />
					<TextField
						label={t`About`}
						value={about}
						onChangeText={setAbout}
						multiline
						minHeight={140}
						maxLength={2600}
					/>
					<TextField
						label={t`Skills, separated by commas`}
						value={skills}
						onChangeText={setSkills}
						multiline
						minHeight={72}
					/>
					<Button
						label={checked ? t`Check again` : t`Check my profile`}
						tone="primary"
						block
						disabled={!headline.trim() && !about.trim() && !skills.trim()}
						onPress={() => setChecked(true)}
					/>
				</View>

				{scores && (
					<>
						<SectionHeading title={t`How it reads`} count={t`${scores.overall} / 100`} />
						<Text variant="caption" color="ink3" style={{ paddingHorizontal: 24 }}>
							{t`A guide to what LinkedIn readers notice, not a ranking or a prediction.`}
						</Text>
						{scores.sections
							.filter((section) => ["headline", "about", "skills"].includes(section.section))
							.map((section) => (
								<View key={section.section} style={{ paddingHorizontal: 24, paddingTop: 12 }}>
									<Card gap={6}>
										<View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
											<Text variant="label">{sectionName(section.section)}</Text>
											<Badge
												label={`${section.score}`}
												tone={section.score >= 80 ? "accent" : section.score >= 50 ? "info" : "warn"}
											/>
										</View>
										{section.checks
											.filter((check) => !check.ok)
											.map((check) => (
												<Text key={check.code} variant="small" color="ink2">
													{`• ${checkReason(check)}`}
												</Text>
											))}
										{section.checks.every((check) => check.ok) && (
											<Text variant="small" color="ink2">
												{t`Nothing to change here.`}
											</Text>
										)}
									</Card>
								</View>
							))}

						<SectionHeading title={t`Suggested rewrites`} />
						<View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 24, flexWrap: "wrap" }}>
							<Button
								label={t`Ask my AI model: headline`}
								tone="secondary"
								disabled={ask.isPending}
								onPress={() => ask.mutate("headline")}
							/>
							<Button
								label={t`Ask my AI model: About`}
								tone="secondary"
								disabled={ask.isPending}
								onPress={() => ask.mutate("about")}
							/>
						</View>
						{[...ai, ...local].length === 0 ? (
							<Text variant="small" color="ink2" style={{ padding: 24 }}>
								{resumeData
									? t`Your resume has nothing more to offer for these sections.`
									: t`Choose a resume to get suggestions built from it.`}
							</Text>
						) : (
							[...ai, ...local].map((proposal) => <ProposalCard key={cardKey(proposal)} proposal={proposal} />)
						)}
					</>
				)}
			</ResourceState>
		</PushScreen>
	);
}

/** A card belongs to one proposed wording, so a new suggestion in the same place starts fresh (as on the web). */
const cardKey = (proposal: CoachProposal) => {
	let hash = 0;
	for (const char of proposal.after) hash = (Math.imul(hash, 31) + (char.codePointAt(0) ?? 0)) | 0;
	return `${proposal.id}:${(hash >>> 0).toString(36)}`;
};

function ProposalCard({ proposal }: { proposal: CoachProposal }) {
	const [decision, setDecision] = useState<"copied" | "skipped" | null>(null);
	const copy = async () => {
		await Clipboard.setStringAsync(proposal.after);
		setDecision("copied");
		showToast({ message: t`Copied. Paste it into LinkedIn yourself.` });
	};
	return (
		<View style={{ paddingHorizontal: 24, paddingTop: 12, opacity: decision === "skipped" ? 0.6 : 1 }}>
			<Card gap={8}>
				<View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
					<Text variant="label" style={{ flexShrink: 1 }}>
						{proposal.section === "experience" && proposal.label
							? `${sectionName(proposal.section)}, ${proposal.label}`
							: sectionName(proposal.section)}
					</Text>
					<Badge
						label={proposal.source === "ai" ? t`Your AI model` : t`From your resume`}
						tone={proposal.source === "ai" ? "info" : "neutral"}
					/>
				</View>
				<Text variant="caption" color="ink2">
					{whyProposal(proposal.why, proposal.reasonText)}
				</Text>
				<Text variant="body" selectable>
					{proposal.after}
				</Text>
				{proposal.unsupported.length > 0 && (
					<Text variant="caption" color="warnText">
						{t`Check before you copy: ${proposal.unsupported.map((claim) => claim.text).join(", ")} is not in what you gave.`}
					</Text>
				)}
				{proposal.questions.map((question) => (
					<Text key={question.code} variant="caption" color="ink2">
						{questionText(question)}
					</Text>
				))}
				<View style={{ flexDirection: "row", gap: 8 }}>
					<Button label={decision === "copied" ? t`Copy again` : t`Copy`} tone="primary" onPress={() => void copy()} />
					{decision !== "skipped" && <Button label={t`Skip`} tone="ghost" onPress={() => setDecision("skipped")} />}
				</View>
			</Card>
		</View>
	);
}
