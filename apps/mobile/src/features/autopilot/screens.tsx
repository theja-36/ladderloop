import type { AutopilotItem, AutopilotProposal, AutopilotQuestion } from "@reactive-resume/schema/autopilot";
import type { DismissReason } from "@reactive-resume/schema/listings";
import { t } from "@lingui/core/macro";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { autopilotSummary, dismissReasons, notSentText, questionIsAnswerable, runMessage, stateOf } from "./model";
import {
	autopilotGroups,
	needsWebSession,
	useAutopilotActions,
	useAutopilotAvailable,
	useAutopilotCounts,
	useAutopilotInbox,
	useAutopilotItem,
	useAutopilotSent,
	useMailStatus,
} from "@/data/autopilot";
import { ResourceState } from "@/features/career/shared";
import { Badge, Button, Card, ListRow, PushScreen, SectionHeading, Text, TextField, showToast } from "@/ui";

/**
 * Autopilot, on the phone: what it prepared, waiting for the person (D-077, D-082). Nothing here approves or sends a
 * packet. Approval is one packet at a time on the queue, and turning autopilot on or resuming it is done signed in on
 * the web, because the app signs in with a token.
 */
export function AutopilotScreen() {
	const available = useAutopilotAvailable();
	if (!available) return <Unavailable />;
	return <AutopilotInboxScreen />;
}

function Unavailable() {
	return (
		<PushScreen title={t`Autopilot`}>
			<View style={{ padding: 24 }}>
				<Card>
					<Text variant="body">{t`Autopilot works with a signed-in account. Sign in to see what it prepared for you.`}</Text>
				</Card>
			</View>
		</PushScreen>
	);
}

function AutopilotInboxScreen() {
	const router = useRouter();
	const counts = useAutopilotCounts();
	const inbox = useAutopilotInbox();
	const sent = useAutopilotSent();
	const mail = useMailStatus();
	const actions = useAutopilotActions();
	const state = counts.data ? stateOf(counts.data) : null;
	const groups = autopilotGroups(inbox.data ?? []);

	const refused = (error: unknown, fallback: string) =>
		showToast({ message: needsWebSession(error) ? t`Do this on the web app, signed in.` : fallback });

	return (
		<PushScreen title={t`Autopilot`} subtitle={t`Applications prepared for you, waiting for your say.`}>
			<ResourceState
				pending={counts.isPending || inbox.isPending}
				error={counts.isError || inbox.isError}
				retry={() => void Promise.all([counts.refetch(), inbox.refetch()])}
			>
				{counts.data && state && (
					<View style={{ paddingHorizontal: 24, paddingTop: 8 }}>
						<Card gap={12}>
							<View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
								<Text variant="heading">{t`Autopilot`}</Text>
								<Badge
									label={state === "on" ? t`On` : state === "paused" ? t`Paused` : t`Off`}
									tone={state === "on" ? "accent" : state === "paused" ? "warn" : "neutral"}
								/>
							</View>
							<Text variant="small" color="ink2">
								{autopilotSummary(counts.data)}
							</Text>
							{state === "on" && (
								<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
									<Button
										label={t`Pause autopilot`}
										tone="secondary"
										disabled={actions.pause.isPending}
										onPress={() =>
											actions.pause.mutate(undefined, {
												onError: (error) => refused(error, t`Couldn't pause autopilot. Try again.`),
											})
										}
									/>
									<Button
										label={t`Look for matches now`}
										tone="secondary"
										disabled={actions.runNow.isPending}
										onPress={() =>
											actions.runNow.mutate(undefined, {
												onSuccess: (result) => showToast({ message: runMessage(result) }),
												onError: (error) => refused(error, t`Couldn't look for matches. Try again.`),
											})
										}
									/>
								</View>
							)}
							{state === "paused" && (
								<Text variant="small">{t`Paused. Resume it on the web app, signed in: the app can pause autopilot but never switch it back on.`}</Text>
							)}
							{state === "off" && (
								<Text variant="small">{t`Autopilot is off. Turn it on in the web app, signed in, under Applications → Autopilot.`}</Text>
							)}
						</Card>
					</View>
				)}
				<SectionHeading title={t`Ready to review`} count={String(groups.ready.length)} />
				{groups.ready.length === 0 ? (
					<Text variant="small" color="ink2" style={{ paddingHorizontal: 24 }}>
						{t`Nothing is waiting for a decision.`}
					</Text>
				) : (
					groups.ready.map((item, index) => (
						<ItemRow
							key={item.id}
							item={item}
							last={index === groups.ready.length - 1}
							onPress={() => router.push(`/career/autopilot/${item.id}`)}
						/>
					))
				)}
				<SectionHeading title={t`Needs your input`} count={String(groups.needsInput.length)} />
				{groups.needsInput.length === 0 ? (
					<Text variant="small" color="ink2" style={{ paddingHorizontal: 24 }}>
						{t`Nothing needs your input.`}
					</Text>
				) : (
					groups.needsInput.map((item, index) => (
						<ItemRow
							key={item.id}
							item={item}
							last={index === groups.needsInput.length - 1}
							onPress={() => router.push(`/career/autopilot/${item.id}`)}
						/>
					))
				)}
				<SectionHeading title={t`Sent for you`} count={String(sent.data?.length ?? 0)} />
				{(sent.data?.length ?? 0) === 0 ? (
					<Text variant="small" color="ink2" style={{ paddingHorizontal: 24 }}>
						{t`Nothing sent yet. Only applications to employers that ask for them by email are sent for you.`}
					</Text>
				) : (
					sent.data?.map((item, index) => (
						<ListRow
							key={item.id}
							title={item.listing.title}
							secondary={
								item.sent?.replyAt
									? t`${item.listing.company} · replied`
									: item.sent?.followUpAt
										? t`${item.listing.company} · followed up`
										: t`${item.listing.company} · sent to ${item.sent?.to ?? ""}`
							}
							trailing="caret"
							last={index === (sent.data?.length ?? 0) - 1}
							onPress={() => router.push(`/career/autopilot/${item.id}`)}
						/>
					))
				)}
				<Text variant="caption" color="ink3" style={{ padding: 24 }}>
					{mail.data?.canSend
						? t`Gmail connected: ${mail.data.address ?? ""}. Only postings that ask for applications by email are sent for you; everything else waits for your approval. Change this on the web app.`
						: t`Autopilot prepares and you approve each packet. To have applications sent by email for you, connect Gmail on the web app, signed in.`}
				</Text>
			</ResourceState>
		</PushScreen>
	);
}

function ItemRow({ item, last, onPress }: { item: AutopilotItem; last: boolean; onPress: () => void }) {
	return (
		<ListRow
			title={item.listing.title}
			secondary={[item.listing.company, item.listing.place].filter(Boolean).join(" · ")}
			trailing="caret"
			last={last}
			onPress={onPress}
		/>
	);
}

export function AutopilotItemScreen() {
	const { id = "" } = useLocalSearchParams<{ id: string }>();
	const available = useAutopilotAvailable();
	const item = useAutopilotItem(id);
	if (!available) return <Unavailable />;
	return (
		<PushScreen title={item.data?.listing.title ?? t`Prepared application`} subtitle={item.data?.listing.company}>
			<ResourceState pending={item.isPending} error={item.isError} retry={() => void item.refetch()}>
				{item.data && <ItemDetail item={item.data} />}
			</ResourceState>
		</PushScreen>
	);
}

function ItemDetail({ item }: { item: AutopilotItem }) {
	const router = useRouter();
	const actions = useAutopilotActions();
	const [dismissing, setDismissing] = useState(false);
	const openQuestions = item.questions.filter((question) => !question.answered);
	return (
		<View style={{ gap: 4 }}>
			<SectionHeading title={t`Why it was prepared`} first />
			<View style={{ paddingHorizontal: 24, gap: 6 }}>
				<Text variant="body">{item.why.sentence}</Text>
				{item.why.reasons.map((reason) => (
					<Text key={`r:${reason}`} variant="small" color="ink2">
						{`• ${reason}`}
					</Text>
				))}
				{item.why.gaps.map((gap) => (
					<Text key={`g:${gap}`} variant="small" color="warnText">
						{`• ${gap}`}
					</Text>
				))}
				{item.why.sponsorRegister ? (
					<Text variant="small" color="ink2">
						{item.why.sponsorRegister}
					</Text>
				) : null}
				{item.note ? (
					<Text variant="caption" color="ink3">
						{item.note}
					</Text>
				) : null}
			</View>

			{item.scores && (
				<>
					<SectionHeading title={t`Scores`} />
					<View style={{ paddingHorizontal: 24, gap: 4 }}>
						<Text variant="body">{t`Match ${item.scores.match} (was ${item.scores.matchBefore}) · format ${item.scores.format}, out of 100`}</Text>
						{item.scores.added.length > 0 && (
							<Text variant="small" color="ink2">
								{t`Added from your confirmed skills: ${item.scores.added.join(", ")}.`}
							</Text>
						)}
						{item.sent ? (
							<Text variant="small" color="accentText">
								{t`Sent for you to ${item.sent.to}.`}
							</Text>
						) : item.notSentBecause ? (
							<Text variant="small" color="ink3">
								{t`Not sent for you: ${notSentText(item.notSentBecause)}`}
							</Text>
						) : null}
						<Text variant="caption" color="ink3">
							{t`A guide to how well your resume covers the posting and how plainly it reads, not a prediction of any employer's decision.`}
						</Text>
					</View>
				</>
			)}

			{openQuestions.length > 0 && <SectionHeading title={t`Questions for you`} />}
			{openQuestions.map((question) => (
				<QuestionCard key={question.id} itemId={item.id} question={question} />
			))}

			{item.proposals.length > 0 && <SectionHeading title={t`Drafts`} />}
			{item.proposals.map((proposal) => (
				<ProposalCard key={proposal.id} itemId={item.id} proposal={proposal} />
			))}

			<SectionHeading title={t`What happens next`} />
			<Text variant="small" color="ink2" style={{ paddingHorizontal: 24 }}>
				{t`When the drafts and questions are settled, approve this packet on the queue. Nothing is sent: you apply on the employer's site yourself.`}
			</Text>
			<Text variant="caption" color="ink3" style={{ paddingHorizontal: 24, paddingTop: 8 }}>
				{t`Never done for you: ${item.never.join(", ")}.`}
			</Text>

			<View style={{ padding: 24, gap: 12 }}>
				{dismissing ? (
					<Card gap={8}>
						<Text variant="label">{t`Why isn't it for you?`}</Text>
						{dismissReasons().map((reason) => (
							<Button
								key={reason.value}
								label={reason.label}
								tone="secondary"
								block
								disabled={actions.dismiss.isPending}
								onPress={() =>
									actions.dismiss.mutate(
										{ id: item.id, reason: reason.value as DismissReason },
										{
											onSuccess: () => {
												showToast({ message: t`Moved to Trash. It won't be prepared again.` });
												router.back();
											},
											onError: () => showToast({ message: t`Couldn't dismiss it. Try again.` }),
										},
									)
								}
							/>
						))}
						<Button label={t`Cancel`} tone="ghost" onPress={() => setDismissing(false)} />
					</Card>
				) : (
					<Button label={t`Not for me`} tone="dangerGhost" block onPress={() => setDismissing(true)} />
				)}
			</View>
		</View>
	);
}

function ProposalCard({ itemId, proposal }: { itemId: string; proposal: AutopilotProposal }) {
	const actions = useAutopilotActions();
	const pending = proposal.status === "pending";
	const blank = proposal.kind === "cover-letter" && /\[[^\]]{8,}\]/.test(proposal.body);
	const decide = (decision: "accept" | "reject") =>
		actions.decide.mutate(
			{ id: itemId, proposalId: proposal.id, decision },
			{ onError: () => showToast({ message: t`Couldn't save your decision. Try again.` }) },
		);
	return (
		<View style={{ paddingHorizontal: 24, paddingBottom: 12 }}>
			<Card gap={8}>
				<View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
					<Text variant="label" style={{ flexShrink: 1 }}>
						{proposal.title}
					</Text>
					<Badge
						label={
							proposal.status === "accepted" ? t`Accepted` : proposal.status === "rejected" ? t`Rejected` : t`To review`
						}
						tone={proposal.status === "accepted" ? "accent" : proposal.status === "rejected" ? "neutral" : "info"}
					/>
				</View>
				<Text variant="small" selectable>
					{proposal.body}
				</Text>
				{pending && blank && (
					<Text variant="caption" color="warnText">
						{t`It still has a [blank]. Answer the question about it first.`}
					</Text>
				)}
				{pending && (
					<View style={{ flexDirection: "row", gap: 8 }}>
						<Button
							label={t`Accept`}
							tone="primary"
							disabled={blank || actions.decide.isPending}
							onPress={() => decide("accept")}
						/>
						<Button
							label={t`Reject`}
							tone="secondary"
							disabled={actions.decide.isPending}
							onPress={() => decide("reject")}
						/>
					</View>
				)}
			</Card>
		</View>
	);
}

function QuestionCard({ itemId, question }: { itemId: string; question: AutopilotQuestion }) {
	const actions = useAutopilotActions();
	const [answer, setAnswer] = useState("");
	return (
		<View style={{ paddingHorizontal: 24, paddingBottom: 12 }}>
			<Card gap={8} tone="infoSoft">
				<Text variant="body">{question.text}</Text>
				{question.kind === "skill-confirm" ? (
					<View style={{ flexDirection: "row", gap: 8 }}>
						<Button
							label={t`Yes, I have it`}
							tone="primary"
							disabled={actions.answer.isPending}
							onPress={() =>
								actions.answer.mutate(
									{ id: itemId, questionId: question.id, answer: "yes" },
									{ onError: () => showToast({ message: t`Couldn't save your answer. Try again.` }) },
								)
							}
						/>
						<Button
							label={t`No`}
							tone="secondary"
							disabled={actions.answer.isPending}
							onPress={() =>
								actions.answer.mutate(
									{ id: itemId, questionId: question.id, answer: "no" },
									{ onError: () => showToast({ message: t`Couldn't save your answer. Try again.` }) },
								)
							}
						/>
					</View>
				) : questionIsAnswerable(question) ? (
					<>
						<TextField
							label={t`Your answer, in your own words`}
							value={answer}
							onChangeText={setAnswer}
							multiline
							minHeight={88}
						/>
						<Button
							label={t`Save answer`}
							tone="primary"
							disabled={!answer.trim() || actions.answer.isPending}
							onPress={() =>
								actions.answer.mutate(
									{ id: itemId, questionId: question.id, answer: answer.trim() },
									{
										onSuccess: () => setAnswer(""),
										onError: () => showToast({ message: t`Couldn't save your answer. Try again.` }),
									},
								)
							}
						/>
					</>
				) : (
					<Text variant="caption" color="ink2">
						{t`Settle this on the web app; it needs a screen the phone doesn't have yet.`}
					</Text>
				)}
			</Card>
		</View>
	);
}
