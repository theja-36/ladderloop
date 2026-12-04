import type { LinkedInProfile } from "@reactive-resume/resume/linkedin-coach";
import type { ProfileSource } from "@reactive-resume/resume/profile-consistency";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useId, useState } from "react";
import { LINKEDIN_LIMITS, emptyLinkedInProfile } from "@reactive-resume/resume/linkedin-coach";
import { Button } from "@reactive-resume/ui/components/button";
import { Checkbox } from "@reactive-resume/ui/components/checkbox";
import { Input } from "@reactive-resume/ui/components/input";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { getReadableErrorMessage } from "@/libs/error-message";

export type LoadedProfile = { profile: LinkedInProfile; source: ProfileSource };

/**
 * Where the person's LinkedIn text comes from: the data export they downloaded, text they copied, or typing it in.
 * Everything is read in this tab. Nothing is uploaded, stored, or fetched from LinkedIn.
 */
export function ProfileSourceForm({
	customUrl,
	onLoad,
}: {
	/** The profile address the person saved earlier, so they need not paste it again. */
	customUrl: string;
	onLoad: (loaded: LoadedProfile) => void;
}) {
	const fileId = useId();
	const textId = useId();
	const [file, setFile] = useState<File | null>(null);
	const [pasted, setPasted] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);

	const read = async () => {
		setError(null);
		setBusy(true);
		try {
			const { profileFromResumeData } = await import("@reactive-resume/resume/linkedin-coach-plans");
			if (file) {
				const { parseLinkedInExport } = await import("@reactive-resume/import/linkedin");
				const profile = profileFromResumeData(parseLinkedInExport(new Uint8Array(await file.arrayBuffer())));
				onLoad({ profile: { ...profile, customUrl: profile.customUrl || customUrl }, source: "linkedin-export" });
			} else if (pasted.trim()) {
				const { parseResumeText } = await import("@reactive-resume/import/plain-text");
				const profile = profileFromResumeData(parseResumeText(pasted));
				onLoad({ profile: { ...profile, customUrl: profile.customUrl || customUrl }, source: "pasted-text" });
			} else setError(t`Add your LinkedIn export or paste your profile text first.`);
		} catch (caught) {
			setError(getReadableErrorMessage(caught, t`Couldn't read that. Check the file or text and try again.`));
		} finally {
			setBusy(false);
		}
	};

	return (
		<form
			className="grid gap-4 card p-4"
			onSubmit={(event) => {
				event.preventDefault();
				void read();
			}}
		>
			<div className="grid gap-1.5">
				<label htmlFor={fileId} className="text-sm font-medium text-ink">
					<Trans>LinkedIn data export (.zip)</Trans>
				</label>
				<input
					id={fileId}
					type="file"
					accept=".zip,application/zip"
					onChange={(event) => setFile(event.target.files?.[0] ?? null)}
					className="max-w-full text-sm text-ink-2"
				/>
				<p className="text-[13px]/[18px] text-ink-3">
					<Trans>
						On LinkedIn: Settings, Data privacy, Get a copy of your data. Positions, Education, Skills and your profile
						are what's read.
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
					placeholder={t`Your headline, About, experience, education and skills as they appear on your profile`}
				/>
				<p className="text-[13px]/[18px] text-ink-3">
					<Trans>Pasted text is read approximately. You can fix anything below before it is checked.</Trans>
				</p>
			</div>
			<div className="flex flex-wrap items-center gap-3">
				<Button type="submit" loading={busy}>
					<Trans>Check my profile</Trans>
				</Button>
				<Button
					type="button"
					variant="ghost"
					onClick={() => onLoad({ profile: { ...emptyLinkedInProfile(), customUrl }, source: "pasted-text" })}
				>
					<Trans>Type it in instead</Trans>
				</Button>
			</div>
			{error && (
				<p role="alert" className="text-sm text-danger-text">
					{error}
				</p>
			)}
		</form>
	);
}

const Count = ({ value, max }: { value: string; max: number }) => (
	<p className={`text-[12px]/[16px] ${value.length > max ? "text-danger-text" : "text-ink-3"}`}>
		<Trans>
			{value.length} of {max} characters
		</Trans>
	</p>
);

function Field({ label, children }: { label: string; children: (id: string) => React.ReactNode }) {
	const id = useId();
	return (
		<div className="grid gap-1.5">
			<label htmlFor={id} className="text-sm font-medium text-ink">
				{label}
			</label>
			{children(id)}
		</div>
	);
}

function Tick({ label, checked, onChange }: { label: string; checked: boolean; onChange: (next: boolean) => void }) {
	const id = useId();
	return (
		<div className="flex items-center gap-2.5">
			<Checkbox id={id} checked={checked} onCheckedChange={(next) => onChange(next === true)} />
			<label htmlFor={id} className="text-sm text-ink-2">
				{label}
			</label>
		</div>
	);
}

/** The profile as it was read, editable, with the things only the person can see on LinkedIn ticked by them. */
export function ProfileEditor({
	profile,
	onChange,
	onReset,
}: {
	profile: LinkedInProfile;
	onChange: (next: LinkedInProfile) => void;
	onReset: () => void;
}) {
	const [skills, setSkills] = useState(profile.skills.join(", "));
	const self = (patch: Partial<LinkedInProfile["self"]>) =>
		onChange({ ...profile, self: { ...profile.self, ...patch } });
	return (
		<div className="grid gap-5 card p-4">
			<p className="text-[13px]/[19px] text-ink-2">
				<Trans>
					This is your profile as {appName} read it. Fix anything that was misread; the checks below use exactly this.
					Nothing here is saved.
				</Trans>
			</p>
			<Field label={t`Headline`}>
				{(id) => (
					<>
						<Input
							id={id}
							value={profile.headline}
							onChange={(event) => onChange({ ...profile, headline: event.target.value })}
						/>
						<Count value={profile.headline} max={LINKEDIN_LIMITS.headline} />
					</>
				)}
			</Field>
			<Field label={t`About`}>
				{(id) => (
					<>
						<Textarea
							id={id}
							className="min-h-32"
							value={profile.about}
							onChange={(event) => onChange({ ...profile, about: event.target.value })}
						/>
						<Count value={profile.about} max={LINKEDIN_LIMITS.about} />
					</>
				)}
			</Field>
			{profile.experience.length > 0 && (
				<div className="grid gap-3">
					<h3 className="text-sm font-semibold text-ink">
						<Trans>Experience</Trans>
					</h3>
					{profile.experience.map((entry) => (
						<Field key={entry.id} label={[entry.title, entry.company].filter(Boolean).join(", ") || t`Untitled`}>
							{(id) => (
								<Textarea
									id={id}
									value={entry.description}
									onChange={(event) =>
										onChange({
											...profile,
											experience: profile.experience.map((item) =>
												item.id === entry.id ? { ...item, description: event.target.value } : item,
											),
										})
									}
								/>
							)}
						</Field>
					))}
				</div>
			)}
			<Field label={t`Skills, separated by commas`}>
				{(id) => (
					<Textarea
						id={id}
						value={skills}
						onChange={(event) => {
							setSkills(event.target.value);
							onChange({
								...profile,
								skills: event.target.value
									.split(/[,\n]/)
									.map((skill) => skill.trim())
									.filter(Boolean),
							});
						}}
					/>
				)}
			</Field>
			{profile.education.length > 0 && (
				<p className="text-[13px]/[18px] text-ink-3">
					<Trans>Education read: {profile.education.map((entry) => entry.school).join(", ")}.</Trans>
				</p>
			)}
			<div className="grid gap-4 sm:grid-cols-2">
				<Field label={t`Location as shown on your profile`}>
					{(id) => (
						<Input
							id={id}
							value={profile.location}
							onChange={(event) => onChange({ ...profile, location: event.target.value })}
						/>
					)}
				</Field>
				<Field label={t`Your profile address`}>
					{(id) => (
						<Input
							id={id}
							value={profile.customUrl}
							placeholder="linkedin.com/in/your-name"
							onChange={(event) => onChange({ ...profile, customUrl: event.target.value })}
						/>
					)}
				</Field>
			</div>
			<fieldset className="grid gap-2.5">
				<legend className="pb-1 text-sm font-semibold text-ink">
					<Trans>Only you can see these on LinkedIn. Tick what is true.</Trans>
				</legend>
				<Tick label={t`I have a profile photo`} checked={profile.self.photo} onChange={(photo) => self({ photo })} />
				<Tick
					label={t`My photo is clear, recent and just me`}
					checked={profile.self.photoClear}
					onChange={(photoClear) => self({ photoClear })}
				/>
				<Tick label={t`I have a banner image`} checked={profile.self.banner} onChange={(banner) => self({ banner })} />
				<Tick
					label={t`I checked my Open to work setting and it is how I want it`}
					checked={profile.self.openToWorkReviewed}
					onChange={(openToWorkReviewed) => self({ openToWorkReviewed })}
				/>
				<Field label={t`How many items are in Featured`}>
					{(id) => (
						<Input
							id={id}
							type="number"
							inputMode="numeric"
							min={0}
							max={100}
							className="w-24"
							value={profile.self.featured}
							onChange={(event) =>
								self({ featured: Math.max(0, Math.min(100, Math.trunc(Number(event.target.value) || 0))) })
							}
						/>
					)}
				</Field>
			</fieldset>
			<Button variant="ghost" className="w-fit" onClick={onReset}>
				<Trans>Start over with different text</Trans>
			</Button>
		</div>
	);
}
