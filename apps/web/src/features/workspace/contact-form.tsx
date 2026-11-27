import type { ContactRelationship, OutreachContactInput, ReferralStatus } from "@reactive-resume/schema/workspace";
import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { Checkbox } from "@reactive-resume/ui/components/checkbox";
import { Input } from "@reactive-resume/ui/components/input";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { Field } from "./parts";

export const RELATIONSHIP_LABELS: Record<ContactRelationship, () => React.ReactNode> = {
	recruiter: () => <Trans>Recruiter</Trans>,
	"hiring-manager": () => <Trans>Hiring manager</Trans>,
	employee: () => <Trans>Works there</Trans>,
	alumni: () => <Trans>Alumni</Trans>,
	friend: () => <Trans>Friend</Trans>,
	mentor: () => <Trans>Mentor</Trans>,
	other: () => <Trans>Other</Trans>,
};

export const REFERRAL_LABELS: Record<ReferralStatus, () => React.ReactNode> = {
	none: () => <Trans>No referral</Trans>,
	"to-ask": () => <Trans>Referral: to ask</Trans>,
	asked: () => <Trans>Referral: asked</Trans>,
	agreed: () => <Trans>Referral: they agreed</Trans>,
	referred: () => <Trans>Referral: made</Trans>,
	declined: () => <Trans>Referral: declined</Trans>,
};

export type ContactDraftForm = {
	name: string;
	role: string;
	company: string;
	relationship: ContactRelationship;
	referral: ReferralStatus;
	nextFollowUpOn: string;
	note: string;
	profileUrl: string;
	email: string;
	emailSource: string;
	confirmed: boolean;
};

export const emptyContact: ContactDraftForm = {
	name: "",
	role: "",
	company: "",
	relationship: "other",
	referral: "none",
	nextFollowUpOn: "",
	note: "",
	profileUrl: "",
	email: "",
	emailSource: "",
	confirmed: false,
};

type Props = {
	idPrefix: string;
	label: string;
	initial: ContactDraftForm;
	/** The address already on record; a different one needs its source and confirmation. */
	savedEmail: string;
	pending: boolean;
	submitLabel: React.ReactNode;
	onSubmit: (input: OutreachContactInput) => void;
	onCancel?: () => void;
};

export function ContactForm(props: Props) {
	const { idPrefix, initial, savedEmail } = props;
	const { t } = useLingui();
	const [form, setForm] = useState<ContactDraftForm>(initial);
	const set = <K extends keyof ContactDraftForm>(key: K, value: ContactDraftForm[K]) =>
		setForm((current) => ({ ...current, [key]: value }));
	const email = form.email.trim().toLowerCase();
	const needsProof = email !== "" && email !== savedEmail;
	const text = [
		{ key: "name", label: t`Name`, required: true, type: "text", max: 120 },
		{ key: "role", label: t`Their role (optional)`, required: false, type: "text", max: 120 },
		{ key: "company", label: t`Company`, required: true, type: "text", max: 160 },
		{ key: "email", label: t`Email address (optional)`, required: false, type: "email", max: 254 },
		{ key: "profileUrl", label: t`Profile page address (optional)`, required: false, type: "url", max: 500 },
	] as const;

	return (
		<form
			className="grid gap-3 card p-4"
			aria-label={props.label}
			onSubmit={(event) => {
				event.preventDefault();
				if (needsProof && !form.confirmed) return;
				const { nextFollowUpOn, ...rest } = form;
				props.onSubmit({ ...rest, nextFollowUpOn: nextFollowUpOn || null });
			}}
		>
			<div className="grid gap-3 sm:grid-cols-2">
				{text.map((field) => (
					<Field key={field.key} id={`${idPrefix}-${field.key}`} label={field.label}>
						<Input
							id={`${idPrefix}-${field.key}`}
							type={field.type}
							required={field.required}
							maxLength={field.max}
							value={form[field.key]}
							autoComplete="off"
							onChange={(event) => set(field.key, event.target.value)}
						/>
					</Field>
				))}
				<Field id={`${idPrefix}-relationship`} label={<Trans>How you know them</Trans>}>
					<NativeSelect
						id={`${idPrefix}-relationship`}
						value={form.relationship}
						onChange={(event) => set("relationship", event.target.value as ContactRelationship)}
					>
						{Object.entries(RELATIONSHIP_LABELS).map(([value, render]) => (
							<option key={value} value={value}>
								{render()}
							</option>
						))}
					</NativeSelect>
				</Field>
				<Field id={`${idPrefix}-referral`} label={<Trans>Referral</Trans>}>
					<NativeSelect
						id={`${idPrefix}-referral`}
						value={form.referral}
						onChange={(event) => set("referral", event.target.value as ReferralStatus)}
					>
						{Object.entries(REFERRAL_LABELS).map(([value, render]) => (
							<option key={value} value={value}>
								{render()}
							</option>
						))}
					</NativeSelect>
				</Field>
				<Field id={`${idPrefix}-follow-up`} label={<Trans>Follow up on (optional)</Trans>}>
					<Input
						id={`${idPrefix}-follow-up`}
						type="date"
						value={form.nextFollowUpOn}
						onChange={(event) => set("nextFollowUpOn", event.target.value)}
					/>
				</Field>
			</div>
			<Field id={`${idPrefix}-note`} label={<Trans>Your note (optional)</Trans>}>
				<Textarea
					id={`${idPrefix}-note`}
					value={form.note}
					maxLength={2000}
					onChange={(event) => set("note", event.target.value)}
				/>
			</Field>
			{needsProof && (
				<>
					<Field
						id={`${idPrefix}-source`}
						label={<Trans>Where did you get this address?</Trans>}
						hint={<Trans>For example "their page on the company site" or "they gave it to me".</Trans>}
					>
						<Input
							id={`${idPrefix}-source`}
							required
							maxLength={500}
							aria-describedby={`${idPrefix}-source-hint`}
							value={form.emailSource}
							onChange={(event) => set("emailSource", event.target.value)}
						/>
					</Field>
					<label className="flex items-start gap-2 text-[13px]/[18px] text-ink-2">
						<Checkbox checked={form.confirmed} onCheckedChange={(checked) => set("confirmed", checked === true)} />
						{t`I checked this address myself, it isn't a guess, and I may write to this person.`}
					</label>
				</>
			)}
			<div className="flex flex-wrap gap-2">
				<Button type="submit" className="w-fit" disabled={needsProof && !form.confirmed} loading={props.pending}>
					{props.submitLabel}
				</Button>
				{props.onCancel && (
					<Button type="button" variant="ghost" onClick={props.onCancel}>
						<Trans>Cancel</Trans>
					</Button>
				)}
			</div>
		</form>
	);
}
