import { Trans } from "@lingui/react/macro";
import { ATS_RUBRICS } from "@reactive-resume/resume/ats-rubric";

/** What a check measures and what it can't tell you, next to its result. Mirrors `ATS_RUBRICS`. */
export function RubricNote({ kind }: { kind: keyof typeof ATS_RUBRICS }) {
	const { id, version } = ATS_RUBRICS[kind];
	return (
		<details className="mt-2 text-[13px]/[19px] text-ink-2">
			<summary className="cursor-pointer py-1.5 font-medium text-accent-text">
				<Trans>How this is checked, and what it can't tell you</Trans>
			</summary>
			<div className="grid gap-2 pb-2">
				{kind === "parsing" ? (
					<>
						<p>
							<Trans>
								It checks whether software can read the words in your PDF in order: the text is really there, fonts
								decode, columns don't scramble it, and headings and contact details can be found.
							</Trans>
						</p>
						<ul className="grid list-disc gap-1 ps-5">
							<li>
								<Trans>It can't tell whether any employer's system will accept the file.</Trans>
							</li>
							<li>
								<Trans>It doesn't judge the content, or whether anyone would shortlist you.</Trans>
							</li>
							<li>
								<Trans>It's a reading-difficulty indicator, not a pass mark.</Trans>
							</li>
						</ul>
					</>
				) : (
					<>
						<p>
							<Trans>
								It lists which terms in the posting also appear in your resume, allowing for spelling variants and
								common short forms.
							</Trans>
						</p>
						<ul className="grid list-disc gap-1 ps-5">
							<li>
								<Trans>It can't tell whether you have a skill. A missing term may simply not be true of you.</Trans>
							</li>
							<li>
								<Trans>It doesn't know how an employer weighs any term.</Trans>
							</li>
							<li>
								<Trans>It reads only the posting text you saved or pasted.</Trans>
							</li>
						</ul>
					</>
				)}
				<p className="text-xs/4 text-ink-3">
					<Trans>
						Rubric {id}, version {version}. The two checks are never combined into one number.
					</Trans>
				</p>
			</div>
		</details>
	);
}
