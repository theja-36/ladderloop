import type { ApplicationStatus } from "@reactive-resume/schema/applications/data";
import type { StatusSignal } from "@reactive-resume/schema/workspace";
import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { STAGES } from "@reactive-resume/schema/applications/data";
import { MAX_PASTED_MESSAGE } from "@reactive-resume/schema/workspace";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { EmptyState } from "@reactive-resume/ui/components/empty-state";
import { Input } from "@reactive-resume/ui/components/input";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { toast } from "@reactive-resume/ui/components/toast";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { emlAsPaste, MAX_EML_BYTES } from "@reactive-resume/utils/eml";
import { instantDate } from "./format";
import { Boundary, Field } from "./parts";
import { Doodle } from "@/components/art/doodle";
import { Page, PageBody, RootHeader } from "@/components/calm/page";
import { SectionHeading } from "@/components/calm/section-heading";
import { SectionNav } from "@/components/calm/section-nav";
import { StageDot } from "@/components/calm/stage-dot";
import { applicationsListQueryOptions } from "@/features/applications/queries";
import { getStageColor, getStageLabel } from "@/features/applications/stages";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { useConfirm } from "@/hooks/use-confirm";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

function Pending({ signal, applications }: { signal: StatusSignal; applications: ApplicationOption[] }) {
	const { t } = useLingui();
	const [applicationId, setApplicationId] = useState(signal.application?.id ?? "");
	const [status, setStatus] = useState<ApplicationStatus>(signal.suggestedStatus);
	const failed = (error: Error) => toastError(error, t`Couldn't save that. Try again.`);
	const confirm = useMutation({ ...orpc.applicationUpdates.confirm.mutationOptions(), onError: failed });
	const dismiss = useMutation({ ...orpc.applicationUpdates.dismiss.mutationOptions(), onError: failed });
	const suggested = getStageLabel(signal.suggestedStatus);
	return (
		<li
			className="grid gap-3 card p-4 sm:p-5"
			// Tinted by the stage it suggests, so the card already says where the application would move.
			style={{ background: `color-mix(in oklab, ${getStageColor(signal.suggestedStatus)} 7%, var(--raised))` }}
		>
			<div className="grid gap-1.5">
				<p className="flex flex-wrap items-center gap-2 t-heading text-ink">
					<StageDot status={signal.suggestedStatus}>{null}</StageDot>
					<Trans>Looks like: {suggested}</Trans>
					<Badge variant="warn">
						<Trans>Waiting for you</Trans>
					</Badge>
				</p>
				<blockquote className="rounded-e-lg border-s-[3px] border-line-2 bg-raised/70 py-1.5 ps-3 pe-3 text-sm/6 [overflow-wrap:anywhere] text-ink-2 dark:bg-surface/70">
					{signal.evidence}
				</blockquote>
				<p className="text-[12px]/[16px] [overflow-wrap:anywhere] text-ink-3">
					{[signal.subject, signal.senderDomain].filter(Boolean).join(" · ")}
				</p>
			</div>
			<div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_160px]">
				<Field
					id={`application-${signal.id}`}
					label={<Trans>Application</Trans>}
					hint={signal.application ? undefined : <Trans>{appName} couldn't tell which one. Choose it.</Trans>}
				>
					<NativeSelect
						id={`application-${signal.id}`}
						value={applicationId}
						onChange={(event) => setApplicationId(event.target.value)}
					>
						<option value="">{t`Choose an application`}</option>
						{applications.map((application) => (
							<option key={application.id} value={application.id}>
								{`${application.company} · ${application.role} (${getStageLabel(application.status)})`}
							</option>
						))}
					</NativeSelect>
				</Field>
				<Field id={`status-${signal.id}`} label={<Trans>Move it to</Trans>}>
					<NativeSelect
						id={`status-${signal.id}`}
						value={status}
						onChange={(event) => setStatus(event.target.value as ApplicationStatus)}
					>
						{STAGES.map((stage) => (
							<option key={stage.value} value={stage.value}>
								{getStageLabel(stage.value)}
							</option>
						))}
					</NativeSelect>
				</Field>
			</div>
			<div className="flex flex-wrap gap-2">
				<Button
					size="sm"
					disabled={!applicationId}
					loading={confirm.isPending}
					onClick={() => confirm.mutate({ id: signal.id, applicationId, status })}
				>
					<Trans>Confirm</Trans>
				</Button>
				<Button size="sm" variant="ghost" onClick={() => dismiss.mutate({ id: signal.id })}>
					<Trans>Not right, dismiss</Trans>
				</Button>
			</div>
		</li>
	);
}

type ApplicationOption = { id: string; company: string; role: string; status: ApplicationStatus };

export function ApplicationUpdatesPage() {
	const { t, i18n } = useLingui();
	const confirmAction = useConfirm();
	const [message, setMessage] = useState("");
	const [nothing, setNothing] = useState(false);
	const [opened, setOpened] = useState(false);
	/** The file is read here, in the browser. Only the text shown in the box is ever sent, when the person asks. */
	const openFile = async (file: File) => {
		if (file.size > MAX_EML_BYTES) {
			toast.add({ type: "error", description: t`That file is too large. Open it and paste the words instead.` });
			return;
		}
		const bytes = new Uint8Array(await file.arrayBuffer());
		let raw = "";
		for (let start = 0; start < bytes.length; start += 32_768)
			raw += String.fromCharCode(...bytes.subarray(start, start + 32_768));
		const text = emlAsPaste(raw, MAX_PASTED_MESSAGE);
		if (!text) {
			toast.add({ type: "error", description: t`No message text found in that file.` });
			return;
		}
		setMessage(text);
		setNothing(false);
		setOpened(true);
	};
	const signals = useQuery(orpc.applicationUpdates.list.queryOptions({ input: {} }));
	const applications = useQuery(applicationsListQueryOptions());
	const failed = (error: Error) => toastError(error, t`Couldn't do that. Try again.`);
	const read = useMutation({
		...orpc.applicationUpdates.read.mutationOptions(),
		onSuccess: (result) => {
			setNothing(!result.signal);
			// The pasted text has done its job; it isn't kept on screen or anywhere else.
			if (result.signal) setMessage("");
		},
		onError: failed,
	});
	const remove = useMutation({ ...orpc.applicationUpdates.delete.mutationOptions(), onError: failed });
	const removeAll = useMutation({ ...orpc.applicationUpdates.deleteAll.mutationOptions(), onError: failed });
	const options: ApplicationOption[] = applications.data ?? [];
	const pending = signals.data?.filter((signal) => signal.state === "pending") ?? [];
	const decided = signals.data?.filter((signal) => signal.state !== "pending") ?? [];

	return (
		<Page>
			<PageBody>
				<SectionNav section="applications" />
				<RootHeader
					art={<Doodle name="note" width={64} />}
					title={<Trans>Email updates</Trans>}
					subtitle={<Trans>Paste or open an employer's message. {appName} suggests a status; you decide.</Trans>}
				/>
				<Boundary className="mt-4">
					<Trans>
						{appName} is not connected to your mailbox and asks for no email permission. The pasted text is read once by
						simple English word rules, not a model, and is not stored. Kept for a suggestion: one sentence, the subject
						and the sender's domain, removed after 30 days if undecided, 180 days if decided.
					</Trans>
				</Boundary>

				<form
					className="mt-5 grid gap-3 card p-4"
					onSubmit={(event) => {
						event.preventDefault();
						if (message.trim()) read.mutate({ message });
					}}
				>
					<Field
						id="pasted-message"
						label={<Trans>Message</Trans>}
						hint={<Trans>Include the "From:" and "Subject:" lines if you have them. Leave out anything private.</Trans>}
					>
						<Textarea
							id="pasted-message"
							aria-describedby="pasted-message-hint"
							className="max-h-72 min-h-36"
							maxLength={MAX_PASTED_MESSAGE}
							value={message}
							onChange={(event) => {
								setMessage(event.target.value);
								setNothing(false);
							}}
						/>
					</Field>
					<Field
						id="message-file"
						label={<Trans>Or open a saved email (.eml)</Trans>}
						hint={
							<Trans>
								It is opened in your browser, not uploaded. Check the text above and remove anything private before you
								read it. Attachments are ignored.
							</Trans>
						}
					>
						<Input
							id="message-file"
							type="file"
							accept=".eml,message/rfc822"
							aria-describedby="message-file-hint"
							onChange={(event) => {
								const file = event.target.files?.[0];
								event.target.value = "";
								if (file) void openFile(file);
							}}
						/>
					</Field>
					<p role="status" className="sr-only">
						{opened && <Trans>The email's text is in the message box.</Trans>}
					</p>
					<div className="flex flex-wrap items-center gap-3">
						<Button type="submit" loading={read.isPending} disabled={!message.trim()}>
							<Trans>Read message</Trans>
						</Button>
						<p role="status" className="text-[13px]/[18px] text-ink-2">
							{nothing && <Trans>Nothing here clearly says an application moved. Nothing was saved.</Trans>}
						</p>
					</div>
				</form>

				<SectionHeading>
					<Trans>Waiting for you</Trans>
				</SectionHeading>
				{signals.isPending ? (
					<CareerLoading />
				) : signals.isError ? (
					<CareerLoadError onRetry={() => void signals.refetch()} />
				) : pending.length === 0 ? (
					<EmptyState variant="compact" title={<Trans>No suggestion is waiting.</Trans>} />
				) : (
					<ul data-stagger className="grid gap-3" aria-label={t`Suggestions waiting for you`}>
						{pending.map((signal) => (
							<Pending key={signal.id} signal={signal} applications={options} />
						))}
					</ul>
				)}

				{decided.length > 0 && (
					<>
						<SectionHeading
							action={
								<button
									type="button"
									onClick={async () => {
										if (
											await confirmAction(t`Delete every suggestion?`, {
												description: t`Your applications keep their current status.`,
											})
										)
											removeAll.mutate({});
									}}
								>
									<Trans>Delete all</Trans>
								</button>
							}
						>
							<Trans>Decided</Trans>
						</SectionHeading>
						<ul className="grid divide-y divide-line card">
							{decided.map((signal) => (
								<li key={signal.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
									<span className="grid min-w-0 flex-1 basis-60 gap-0.5">
										<span className="text-sm [overflow-wrap:anywhere] text-ink">
											{signal.application
												? `${signal.application.company} · ${signal.application.role}`
												: t`No application`}
										</span>
										<span className="text-[12px]/[16px] text-ink-3">
											{signal.appliedStatus ? (
												t`You moved it to ${getStageLabel(signal.appliedStatus)}`
											) : (
												<Trans>You dismissed this</Trans>
											)}
											{` · ${instantDate(signal.createdAt, i18n.locale)}`}
										</span>
									</span>
									<Button size="sm" variant="ghost" onClick={() => remove.mutate({ id: signal.id })}>
										<Trans>Delete</Trans>
									</Button>
								</li>
							))}
						</ul>
					</>
				)}
			</PageBody>
		</Page>
	);
}
