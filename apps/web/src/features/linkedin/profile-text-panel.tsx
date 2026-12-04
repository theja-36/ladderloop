import type { ApplicationProfileData } from "@reactive-resume/schema/application-profile";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { applicationProfileDataSchema } from "@reactive-resume/schema/application-profile";
import { Button } from "@reactive-resume/ui/components/button";
import { Input } from "@reactive-resume/ui/components/input";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { toast } from "@reactive-resume/ui/components/toast";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { linkedInProfileUrl, PROFILE_LIMITS, profileText } from "./profile-text";
import { SectionHeading } from "@/components/calm/section-heading";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { toastError } from "@/libs/error-message";
import { client, orpc } from "@/libs/orpc/client";

function Copy({ text, label }: { text: string; label: string }) {
	return (
		<Button
			size="sm"
			variant="secondary"
			className="w-fit"
			aria-label={label}
			disabled={!text}
			onClick={() =>
				void navigator.clipboard.writeText(text).then(
					() => toast.add({ type: "success", description: t`Copied. Paste it into LinkedIn yourself.` }),
					() => toast.add({ type: "error", description: t`Couldn't copy. Select the text and copy it.` }),
				)
			}
		>
			<Trans>Copy</Trans>
		</Button>
	);
}

function Count({ value, max }: { value: string; max: number }) {
	const length = value.length;
	return (
		<p className={`text-[12px]/[16px] ${length > max ? "text-danger-text" : "text-ink-3"}`}>
			<Trans>
				{length} of {max} characters
			</Trans>
		</p>
	);
}

function ProfileAddress() {
	const id = useId();
	const queryClient = useQueryClient();
	const record = useQuery(orpc.applicationProfile.get.queryOptions());
	const saved = record.data?.data.links.find((link) => link.label === "LinkedIn")?.url ?? "";
	const [typed, setTyped] = useState<string | null>(null);
	const value = typed ?? saved;
	const url = linkedInProfileUrl(value);
	const save = useMutation({
		mutationFn: () => {
			const data: ApplicationProfileData = record.data?.data ?? applicationProfileDataSchema.parse({});
			const links = data.links.filter((link) => link.label !== "LinkedIn");
			return client.applicationProfile.save({
				data: { ...data, links: url ? [...links, { label: "LinkedIn", url }] : links },
				expectedRevision: record.data?.revision ?? null,
			});
		},
		onSuccess: (next) => {
			queryClient.setQueryData(orpc.applicationProfile.get.queryKey(), next);
			setTyped(null);
			toast.add({ type: "success", description: t`Saved to your application profile.` });
		},
		onError: (error) => toastError(error, t`Couldn't save the address. Reload and try again.`),
	});
	if (record.isPending) return <CareerLoading />;
	if (record.isError) return <CareerLoadError onRetry={() => void record.refetch()} />;
	return (
		<form
			className="grid gap-1.5"
			onSubmit={(event) => {
				event.preventDefault();
				save.mutate();
			}}
		>
			<label htmlFor={id} className="text-[13px]/[18px] font-medium text-ink-2">
				<Trans>Your profile address</Trans>
			</label>
			<div className="flex gap-2">
				<Input
					id={id}
					value={value}
					placeholder="https://www.linkedin.com/in/your-name"
					className="min-w-0 flex-1"
					onChange={(event) => setTyped(event.target.value)}
				/>
				<Button type="submit" loading={save.isPending} disabled={typed === null || (value.trim() !== "" && !url)}>
					<Trans>Save</Trans>
				</Button>
			</div>
			<p className="text-[12px]/[16px] text-ink-3">
				{value.trim() && !url ? (
					<Trans>That isn't a LinkedIn profile address. It looks like linkedin.com/in/your-name.</Trans>
				) : (
					<Trans>Kept for your application answers. {appName} doesn't open or read it.</Trans>
				)}
			</p>
		</form>
	);
}

function Suggestions({ data }: { data: ResumeData }) {
	const id = useId();
	const result = profileText(data, { skills: t`Skills:`, recent: t`Recent work:` });
	const [headline, setHeadline] = useState(result.headlines[0] ?? "");
	const [about, setAbout] = useState(result.about);
	if (!result.headlines.length && !result.about && !result.roles.length)
		return (
			<p className="text-sm text-ink-2">
				<Trans>This resume has nothing to build from yet. Add a headline, summary or experience to it.</Trans>
			</p>
		);
	return (
		<div className="grid gap-5">
			<div className="grid gap-1.5">
				<label htmlFor={`${id}-headline`} className="text-sm font-semibold text-ink">
					<Trans>Headline</Trans>
				</label>
				{result.headlines.length > 1 && (
					<ul className="flex flex-wrap gap-2" aria-label={t`Headline options`}>
						{result.headlines.map((option) => (
							<li key={option}>
								<Button
									size="sm"
									variant="ghost"
									aria-pressed={option === headline}
									className="h-auto text-start whitespace-normal"
									onClick={() => setHeadline(option)}
								>
									{option}
								</Button>
							</li>
						))}
					</ul>
				)}
				<Input id={`${id}-headline`} value={headline} onChange={(event) => setHeadline(event.target.value)} />
				<Count value={headline} max={PROFILE_LIMITS.headline} />
				<Copy text={headline} label={t`Copy the headline`} />
			</div>
			<div className="grid gap-1.5">
				<label htmlFor={`${id}-about`} className="text-sm font-semibold text-ink">
					<Trans>About</Trans>
				</label>
				<Textarea
					id={`${id}-about`}
					value={about}
					className="min-h-40"
					onChange={(event) => setAbout(event.target.value)}
				/>
				<Count value={about} max={PROFILE_LIMITS.about} />
				<Copy text={about} label={t`Copy the About text`} />
			</div>
			{result.roles.length > 0 && (
				<div className="grid gap-3">
					<h3 className="text-sm font-semibold text-ink">
						<Trans>Experience</Trans>
					</h3>
					{result.roles.map((role) => (
						<div key={role.id} className="grid gap-1.5 card p-3">
							<h4 className="text-sm font-medium [overflow-wrap:anywhere] text-ink">{role.title}</h4>
							{role.lines.length === 0 ? (
								<p className="text-[13px]/[18px] text-ink-3">
									<Trans>No description on your resume yet.</Trans>
								</p>
							) : (
								<ul className="list-disc ps-5 text-sm/6 [overflow-wrap:anywhere] text-ink-2">
									{role.lines.map((line) => (
										<li key={line}>{line}</li>
									))}
								</ul>
							)}
							{role.noNumbers && (
								<p className="text-[12px]/[16px] text-ink-3">
									<Trans>No figures here. Add one only if you have a true one.</Trans>
								</p>
							)}
							{role.firstPerson && (
								<p className="text-[12px]/[16px] text-ink-3">
									<Trans>Written about "I". LinkedIn reads well either way; keep it consistent.</Trans>
								</p>
							)}
							<Copy text={role.lines.join("\n")} label={t`Copy the lines for ${role.title}`} />
						</div>
					))}
				</div>
			)}
		</div>
	);
}

function ConnectionNote() {
	const id = useId();
	const [name, setName] = useState("");
	const [company, setCompany] = useState("");
	const [reason, setReason] = useState("");
	const [edited, setEdited] = useState<string | null>(null);
	const built = [
		name.trim() ? t`Hello ${name.trim()},` : t`Hello,`,
		company.trim() ? t`I'm interested in the work at ${company.trim()}.` : "",
		reason.trim(),
		t`I'd be glad to connect.`,
	]
		.filter(Boolean)
		.join(" ");
	const note = edited ?? built;
	const field = (key: string, label: string, value: string, change: (next: string) => void) => (
		<div className="grid gap-1">
			<label htmlFor={`${id}-${key}`} className="text-[13px]/[18px] font-medium text-ink-2">
				{label}
			</label>
			<Input
				id={`${id}-${key}`}
				value={value}
				maxLength={200}
				onChange={(event) => {
					change(event.target.value);
					setEdited(null);
				}}
			/>
		</div>
	);
	return (
		<div className="grid gap-3">
			<div className="grid gap-3 sm:grid-cols-2">
				{field("name", t`Their first name`, name, setName)}
				{field("company", t`Where they work`, company, setCompany)}
			</div>
			{field("reason", t`Why them, in your words`, reason, setReason)}
			<div className="grid gap-1">
				<label htmlFor={`${id}-note`} className="text-[13px]/[18px] font-medium text-ink-2">
					<Trans>Connection note</Trans>
				</label>
				<Textarea id={`${id}-note`} value={note} onChange={(event) => setEdited(event.target.value)} />
				<Count value={note} max={PROFILE_LIMITS.note} />
			</div>
			<div className="flex flex-wrap items-center gap-3">
				<Copy text={note} label={t`Copy the connection note`} />
				<Link to="/dashboard/career/outreach" className="text-sm font-medium text-accent-text">
					<Trans>Keep track of this person</Trans>
				</Link>
			</div>
		</div>
	);
}

/** Profile text for the person to copy across. lol is not connected to LinkedIn and changes nothing there. */
export function ProfileTextPanel() {
	const id = useId();
	const resumes = useQuery(orpc.resume.list.queryOptions());
	const [chosen, setChosen] = useState("");
	const resumeId = chosen || resumes.data?.[0]?.id || "";
	const resume = useQuery({
		...orpc.resume.getById.queryOptions({ input: { id: resumeId } }),
		enabled: Boolean(resumeId),
	});
	const count = resumes.data?.length ?? 0;
	return (
		<>
			<SectionHeading>
				<Trans>Your profile text</Trans>
			</SectionHeading>
			<div className="grid max-w-prose gap-4">
				<ProfileAddress />
				<p className="text-[13px]/[19px] text-ink-2">
					<Trans>
						Built from a resume of yours without AI, using only what it says. Edit it, copy it, and paste it into
						LinkedIn yourself. Character limits are the commonly published ones and may change.
					</Trans>
				</p>
				{resumes.isPending ? (
					<CareerLoading />
				) : resumes.isError ? (
					<CareerLoadError onRetry={() => void resumes.refetch()} />
				) : count === 0 ? (
					<p className="text-sm text-ink-2">
						<Trans>Create or import a resume first.</Trans>{" "}
						<Link to="/dashboard/resumes" className="font-medium text-accent-text underline underline-offset-2">
							<Trans>Go to resumes</Trans>
						</Link>
					</p>
				) : (
					<>
						<div className="grid gap-1">
							<label htmlFor={id} className="text-[13px]/[18px] font-medium text-ink-2">
								<Trans>Resume to build from</Trans>
							</label>
							<NativeSelect id={id} value={resumeId} onChange={(event) => setChosen(event.target.value)}>
								{resumes.data.map((entry) => (
									<option key={entry.id} value={entry.id}>
										{entry.name}
									</option>
								))}
							</NativeSelect>
						</div>
						{resume.isPending ? (
							<CareerLoading />
						) : resume.isError ? (
							<CareerLoadError onRetry={() => void resume.refetch()} />
						) : (
							<Suggestions key={resumeId} data={resume.data.data} />
						)}
					</>
				)}
				<h3 className="pt-3 text-sm font-semibold text-ink">
					<Trans>A note to send with a connection request</Trans>
				</h3>
				<ConnectionNote />
			</div>
		</>
	);
}
