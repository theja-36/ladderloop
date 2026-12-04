import type { ContactDraftForm } from "./contact-form";
import type { OutreachContact, OutreachDraft } from "@reactive-resume/schema/workspace";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { Checkbox } from "@reactive-resume/ui/components/checkbox";
import { EmptyState } from "@reactive-resume/ui/components/empty-state";
import { Input } from "@reactive-resume/ui/components/input";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { toast } from "@reactive-resume/ui/components/toast";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { ContactForm, emptyContact, REFERRAL_LABELS, RELATIONSHIP_LABELS } from "./contact-form";
import { calendarDate, instantDate } from "./format";
import { Boundary, Field } from "./parts";
import { Doodle } from "@/components/art/doodle";
import { Stamp } from "@/components/art/stamp";
import { Page, PageBody, RootHeader } from "@/components/calm/page";
import { SectionHeading } from "@/components/calm/section-heading";
import { SectionNav } from "@/components/calm/section-nav";
import { applicationsListQueryOptions } from "@/features/applications/queries";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { monogram } from "@/features/discover/format";
import { useConfirm } from "@/hooks/use-confirm";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

function useFailed() {
	const { t } = useLingui();
	return (error: Error) => toastError(error, t`Couldn't do that. Try again.`);
}

const BLOCKERS: Record<OutreachDraft["blockers"][number], () => React.ReactNode> = {
	"no-address": () => <Trans>This contact has no confirmed email address.</Trans>,
	placeholder: () => <Trans>Fill in or remove the parts in [square brackets].</Trans>,
	suppressed: () => <Trans>You marked this person as not to be written to.</Trans>,
	replied: () => <Trans>This person replied. Answer them yourself; no more drafts are approved.</Trans>,
	"daily-limit": () => <Trans>You've reached today's limit of approvals.</Trans>,
	empty: () => <Trans>Write a subject and a message.</Trans>,
	"already-sent": () => <Trans>You recorded this as sent.</Trans>,
};

function Draft({ draft, contact }: { draft: OutreachDraft; contact: OutreachContact }) {
	const { t, i18n } = useLingui();
	const failed = useFailed();
	const [subject, setSubject] = useState(draft.subject);
	const [body, setBody] = useState(draft.body);
	const save = useMutation({ ...orpc.outreach.updateDraft.mutationOptions(), onError: failed });
	const approve = useMutation({ ...orpc.outreach.approve.mutationOptions(), onError: failed });
	const recordSent = useMutation({ ...orpc.outreach.recordSent.mutationOptions(), onError: failed });
	const remove = useMutation({ ...orpc.outreach.deleteDraft.mutationOptions(), onError: failed });
	const changed = subject !== draft.subject || body !== draft.body;
	const recipient = contact.email ?? contact.name;
	const copy = async () => {
		try {
			await navigator.clipboard.writeText(`${draft.subject}\n\n${draft.body}`);
			toast.add({ type: "success", description: t`Copied. Send it from your own email.` });
		} catch {
			toast.add({ type: "error", description: t`Couldn't copy. Select the text and copy it yourself.` });
		}
	};

	return (
		<li className="grid gap-3 rounded-xl border-[1.5px] border-outline bg-raised p-4 shadow-card dark:bg-surface">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<p className="text-[13px]/[18px] font-medium text-ink-2">
					<Trans>To {recipient}</Trans>
				</p>
				{draft.sentAt ? (
					<Badge variant="info">
						<Trans>You sent it {instantDate(draft.sentAt, i18n.locale)}</Trans>
					</Badge>
				) : draft.approvedAt ? (
					<Badge variant="accent">
						<Trans>Approved</Trans>
					</Badge>
				) : (
					<Badge variant="neutral">
						<Trans>Draft</Trans>
					</Badge>
				)}
			</div>
			<Field id={`subject-${draft.id}`} label={<Trans>Subject</Trans>}>
				<Input
					id={`subject-${draft.id}`}
					value={subject}
					maxLength={200}
					readOnly={Boolean(draft.sentAt)}
					onChange={(event) => setSubject(event.target.value)}
				/>
			</Field>
			<Field id={`body-${draft.id}`} label={<Trans>Message</Trans>}>
				<Textarea
					id={`body-${draft.id}`}
					value={body}
					maxLength={5000}
					readOnly={Boolean(draft.sentAt)}
					className="max-h-96"
					onChange={(event) => setBody(event.target.value)}
				/>
			</Field>
			{!draft.sentAt && draft.blockers.length > 0 && !changed && (
				<ul className="grid gap-1 text-[13px]/[18px] text-warn-text">
					{draft.blockers.map((blocker) => (
						<li key={blocker}>{BLOCKERS[blocker]()}</li>
					))}
				</ul>
			)}
			<div className="flex flex-wrap items-center gap-2">
				{!draft.sentAt && (
					<Button
						size="sm"
						variant="secondary"
						disabled={!changed || !subject.trim() || !body.trim()}
						loading={save.isPending}
						onClick={() => save.mutate({ id: draft.id, subject, body })}
					>
						<Trans>Save changes</Trans>
					</Button>
				)}
				{!draft.sentAt && !draft.approvedAt && (
					<Button
						size="sm"
						disabled={changed || draft.blockers.length > 0}
						loading={approve.isPending}
						onClick={() => approve.mutate({ id: draft.id, payloadHash: draft.payloadHash })}
					>
						<Trans>Approve this exact text</Trans>
					</Button>
				)}
				{draft.approvedAt && !changed && (
					<Button size="sm" variant={draft.sentAt ? "secondary" : "primary"} onClick={() => void copy()}>
						<Trans>Copy</Trans>
					</Button>
				)}
				{draft.approvedAt && !draft.sentAt && !changed && (
					<Button size="sm" variant="secondary" onClick={() => recordSent.mutate({ id: draft.id })}>
						<Trans>I sent this myself</Trans>
					</Button>
				)}
				<Button size="sm" variant="ghost" className="ms-auto" onClick={() => remove.mutate({ id: draft.id })}>
					<Trans>Delete draft</Trans>
				</Button>
			</div>
		</li>
	);
}

/** A person's initials on a round paper disc; their employer's stamp sits on its corner, like one on a letter. */
function PersonMark({ name, company }: { name: string; company: string }) {
	const initials = name
		.trim()
		.split(/\s+/)
		.slice(0, 2)
		.map((part) => part.charAt(0).toLocaleUpperCase())
		.join("");
	return (
		<span aria-hidden="true" className="relative mt-0.5 shrink-0">
			<span className="grid size-11 place-items-center rounded-full border-[1.5px] border-outline bg-sunken font-display text-[15px] font-bold tracking-[-0.01em] text-ink-2">
				{initials}
			</span>
			{company.trim() && (
				<Stamp seed={company} size={22} className="absolute -end-1.5 -bottom-1 rotate-6">
					{monogram(company).slice(0, 1)}
				</Stamp>
			)}
		</span>
	);
}

function Contact({ contact }: { contact: OutreachContact }) {
	const { t, i18n } = useLingui();
	const failed = useFailed();
	const confirmAction = useConfirm();
	const [applicationId, setApplicationId] = useState("");
	const [factIds, setFactIds] = useState<string[]>([]);
	const [editing, setEditing] = useState(false);
	const applications = useQuery(applicationsListQueryOptions());
	const portfolio = useQuery(orpc.portfolio.read.queryOptions({ input: {} }));
	const create = useMutation({ ...orpc.outreach.createDraft.mutationOptions(), onError: failed });
	const update = useMutation({
		...orpc.outreach.updateContact.mutationOptions(),
		onSuccess: () => setEditing(false),
		onError: failed,
	});
	const replied = useMutation({ ...orpc.outreach.setReplied.mutationOptions(), onError: failed });
	const suppressed = useMutation({ ...orpc.outreach.setSuppressed.mutationOptions(), onError: failed });
	const remove = useMutation({ ...orpc.outreach.deleteContact.mutationOptions(), onError: failed });
	const name = contact.name;
	const stopped = contact.suppressed || contact.repliedAt !== null;
	const facts = portfolio.data?.facts.slice(0, 8) ?? [];
	const { email, emailSource, confirmedAt, nextFollowUpOn } = contact;
	const confirmedOn = confirmedAt ? instantDate(confirmedAt, i18n.locale) : "";
	const followUpOn = nextFollowUpOn ? calendarDate(nextFollowUpOn, i18n.locale) : "";

	return (
		<li className="grid gap-3 card p-4 sm:p-5">
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div className="flex min-w-0 flex-1 items-start gap-3.5">
					<PersonMark name={contact.name} company={contact.company} />
					<div className="grid min-w-0 gap-0.5">
						<h3 className="t-heading [overflow-wrap:anywhere] text-ink">{contact.name}</h3>
						<p className="text-[13px]/[18px] [overflow-wrap:anywhere] text-ink-2">
							{[contact.role, contact.company, email].filter(Boolean).join(" · ")}
						</p>
						{email && (
							<p className="text-[12px]/[16px] [overflow-wrap:anywhere] text-ink-3">
								<Trans>
									Where you got it: {emailSource}. You confirmed it {confirmedOn}.
								</Trans>
							</p>
						)}
						{followUpOn && (
							<p className="text-[13px]/[18px] text-ink-2">
								<Trans>Follow up on {followUpOn}</Trans>
							</p>
						)}
						{contact.note && (
							<p className="text-[13px]/[18px] [overflow-wrap:anywhere] whitespace-pre-line text-ink-2">
								{contact.note}
							</p>
						)}
						{contact.profileUrl && (
							<a
								href={contact.profileUrl}
								target="_blank"
								rel="noreferrer noopener"
								className="w-fit text-[13px]/[18px] font-medium [overflow-wrap:anywhere] text-accent-text"
							>
								<Trans>Open their profile page</Trans>
							</a>
						)}
					</div>
				</div>
				<div className="flex flex-wrap gap-1.5">
					<Badge variant="neutral">{RELATIONSHIP_LABELS[contact.relationship]()}</Badge>
					{contact.referral !== "none" && <Badge variant="accent">{REFERRAL_LABELS[contact.referral]()}</Badge>}
					{contact.suppressed && (
						<Badge variant="danger">
							<Trans>Don't write</Trans>
						</Badge>
					)}
					{contact.repliedAt && (
						<Badge variant="info">
							<Trans>Replied</Trans>
						</Badge>
					)}
				</div>
			</div>

			{editing && (
				<ContactForm
					idPrefix={`edit-${contact.id}`}
					label={t`Edit ${name}`}
					// Only the form's own fields: the server refuses anything else.
					initial={{
						name: contact.name,
						role: contact.role,
						company: contact.company,
						relationship: contact.relationship,
						referral: contact.referral,
						nextFollowUpOn: nextFollowUpOn ?? "",
						note: contact.note,
						profileUrl: contact.profileUrl,
						email: email ?? "",
						emailSource,
						confirmed: false,
					}}
					savedEmail={email ?? ""}
					pending={update.isPending}
					submitLabel={<Trans>Save contact</Trans>}
					onCancel={() => setEditing(false)}
					onSubmit={(input) => update.mutate({ ...input, id: contact.id })}
				/>
			)}

			{contact.drafts.length > 0 && (
				<ul className="grid gap-3">
					{contact.drafts.map((draft) => (
						<Draft key={`${draft.id}-${draft.payloadHash}`} draft={draft} contact={contact} />
					))}
				</ul>
			)}

			{!stopped && email && (
				<details className="rounded-xl border-[1.5px] border-outline">
					<summary className="cursor-pointer px-3.5 py-2.5 text-[13px]/[18px] font-medium text-accent-text">
						<Trans>Start a draft to {name}</Trans>
					</summary>
					<div className="grid gap-3 border-t border-line p-3.5">
						<Field id={`about-${contact.id}`} label={<Trans>About an application (optional)</Trans>}>
							<NativeSelect
								id={`about-${contact.id}`}
								value={applicationId}
								onChange={(event) => setApplicationId(event.target.value)}
							>
								<option value="">{t`None`}</option>
								{applications.data?.map((application) => (
									<option key={application.id} value={application.id}>
										{`${application.company} · ${application.role}`}
									</option>
								))}
							</NativeSelect>
						</Field>
						{facts.length > 0 && (
							<fieldset className="grid gap-1.5">
								<legend className="pb-1 text-[13px]/[18px] font-medium text-ink-2">
									<Trans>Include up to three of your own facts</Trans>
								</legend>
								{facts.map((fact) => (
									<label key={fact.id} className="flex items-start gap-2 text-[13px]/[18px] text-ink-2">
										<Checkbox
											checked={factIds.includes(fact.id)}
											disabled={factIds.length >= 3 && !factIds.includes(fact.id)}
											onCheckedChange={(checked) =>
												setFactIds((current) =>
													checked === true ? [...current, fact.id] : current.filter((id) => id !== fact.id),
												)
											}
										/>
										<span className="min-w-0 [overflow-wrap:anywhere]">{fact.text}</span>
									</label>
								))}
							</fieldset>
						)}
						<Button
							size="sm"
							className="w-fit"
							loading={create.isPending}
							onClick={() => create.mutate({ contactId: contact.id, applicationId: applicationId || null, factIds })}
						>
							<Trans>Start draft</Trans>
						</Button>
					</div>
				</details>
			)}

			<div className="flex flex-wrap gap-2 border-t border-line pt-3">
				<Button size="sm" variant="ghost" aria-expanded={editing} onClick={() => setEditing((open) => !open)}>
					<Trans>Edit details</Trans>
				</Button>
				<Button
					size="sm"
					variant="ghost"
					onClick={() => replied.mutate({ id: contact.id, value: contact.repliedAt === null })}
				>
					{contact.repliedAt ? <Trans>Undo "they replied"</Trans> : <Trans>They replied</Trans>}
				</Button>
				{email && (
					<Button
						size="sm"
						variant="ghost"
						onClick={() => suppressed.mutate({ id: contact.id, value: !contact.suppressed })}
					>
						{contact.suppressed ? <Trans>Allow writing again</Trans> : <Trans>Don't write to them</Trans>}
					</Button>
				)}
				<Button
					size="sm"
					variant="ghost"
					className="ms-auto"
					onClick={async () => {
						if (
							await confirmAction(t`Delete ${name} and their drafts?`, {
								description: t`If you marked them "don't write", that is still remembered.`,
								confirmText: t`Delete`,
								variant: "danger",
							})
						)
							remove.mutate({ id: contact.id });
					}}
				>
					<Trans>Delete contact</Trans>
				</Button>
			</div>
		</li>
	);
}

export function OutreachPage() {
	const query = useQuery(orpc.outreach.overview.queryOptions({ input: {} }));
	const { t } = useLingui();
	const failed = useFailed();
	const [initial, setInitial] = useState<ContactDraftForm>(emptyContact);
	// A new key remounts the form, which is how a suggestion fills it and how it empties after saving.
	const [formKey, setFormKey] = useState(0);
	const [referralOnly, setReferralOnly] = useState(false);
	const add = useMutation({
		...orpc.outreach.addContact.mutationOptions(),
		onSuccess: () => {
			setInitial(emptyContact);
			setFormKey((key) => key + 1);
		},
		onError: failed,
	});
	const contacts = query.data?.contacts.filter((contact) => !referralOnly || contact.referral !== "none") ?? [];

	return (
		<Page>
			<PageBody>
				<SectionNav section="career" />
				<RootHeader
					art={<Doodle name="plane" width={64} />}
					title={<Trans>Contacts</Trans>}
					subtitle={<Trans>Who you know, where a referral stands, and one careful message at a time.</Trans>}
				/>
				<Boundary className="mt-4">
					<Trans>
						{appName} can't send email or message anyone. It never looks up or guesses addresses. You approve the exact
						text, copy it, and send it from your own account.
					</Trans>
				</Boundary>

				<SectionHeading>
					<Trans>Add a contact</Trans>
				</SectionHeading>
				{(query.data?.candidates.length ?? 0) > 0 && (
					<div className="mb-3 grid gap-1.5">
						<p className="text-[13px]/[18px] text-ink-3">
							<Trans>Named on your applications. Choose one to fill the form, then check it.</Trans>
						</p>
						<div className="flex flex-wrap gap-1.5">
							{query.data?.candidates.map((person) => (
								<Button
									key={`${person.applicationId}-${person.name}`}
									size="sm"
									variant="secondary"
									onClick={() => {
										setInitial({
											...emptyContact,
											name: person.name,
											role: person.role,
											company: person.company,
											email: person.email,
										});
										setFormKey((key) => key + 1);
									}}
								>
									{`${person.name} · ${person.company}`}
								</Button>
							))}
						</div>
					</div>
				)}
				<ContactForm
					key={formKey}
					idPrefix="contact"
					label={t`Add a contact`}
					initial={initial}
					savedEmail=""
					pending={add.isPending}
					submitLabel={<Trans>Add contact</Trans>}
					onSubmit={(input) => add.mutate(input)}
				/>

				<SectionHeading
					note={
						query.data && (
							<Plural
								value={query.data.approvalsLeftToday}
								one="# approval left today"
								other="# approvals left today"
							/>
						)
					}
				>
					<Trans>Your contacts</Trans>
				</SectionHeading>
				{query.isPending ? (
					<CareerLoading />
				) : query.isError ? (
					<CareerLoadError onRetry={() => void query.refetch()} />
				) : query.data.contacts.length === 0 ? (
					<EmptyState variant="compact" title={<Trans>No contact yet.</Trans>} />
				) : (
					<>
						<label className="mb-2 flex w-fit items-center gap-2 text-[13px]/[18px] text-ink-2">
							<Checkbox checked={referralOnly} onCheckedChange={(checked) => setReferralOnly(checked === true)} />
							{t`Only contacts with a referral in progress`}
						</label>
						<ul data-stagger className="grid gap-4" aria-label={t`Your contacts`}>
							{contacts.map((contact) => (
								<Contact key={contact.id} contact={contact} />
							))}
						</ul>
					</>
				)}
			</PageBody>
		</Page>
	);
}
