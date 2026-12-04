import type { ApplicationPacket } from "@reactive-resume/schema/applications/autofill";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import { FILL_SHEET_HOURS, packetFillSheet } from "@reactive-resume/schema/applications/autofill";
import { Button } from "@reactive-resume/ui/components/button";
import { toast } from "@reactive-resume/ui/components/toast";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { formatList } from "@reactive-resume/utils/locale";

/** The names the sheet uses for fields lol knows; a saved answer is shown under its own question. */
function fieldName(label: string) {
	if (label === "First name") return t`First name`;
	if (label === "Last name") return t`Last name`;
	if (label === "Full name") return t`Full name`;
	if (label === "Email") return t`Email`;
	if (label === "Phone") return t`Phone`;
	if (label === "Work history") return t`Work history`;
	return label;
}

/** Field by field, what the browser helper would write on this one form, then a copy to hand to it. */
export function FillSheetPanel({ packet }: { packet: ApplicationPacket }) {
	const [blocked, setBlocked] = useState(false);
	const filled = packetFillSheet(packet);

	if (!filled)
		return (
			<section aria-label={t`Filling the form`} className="grid gap-1 rounded-xl border-[1.5px] border-outline p-3.5">
				<p className="t-label">
					<Trans>Copy this one by hand</Trans>
				</p>
				<p className="text-[13px]/[18px] text-ink-2">
					<Trans>
						{appName} has no field list for this site, so the browser helper can't fill it. It has one for Greenhouse,
						Lever and Ashby forms.
					</Trans>
				</p>
			</section>
		);

	const { sheet, leftOut } = filled;
	const skipped = formatList(document.documentElement.lang || "en", leftOut.map(fieldName));
	const copy = () =>
		navigator.clipboard.writeText(JSON.stringify(sheet)).then(
			() => {
				setBlocked(false);
				toast.add({ type: "success", description: t`Fill sheet copied.` });
			},
			() => setBlocked(true),
		);

	return (
		<section aria-label={t`Filling the form`} className="grid gap-3 rounded-xl border-[1.5px] border-outline p-3.5">
			<div className="grid gap-1">
				<p className="t-label">
					<Trans>Fill it with the browser helper</Trans>
				</p>
				<p className="text-[13px]/[18px] text-ink-2">
					<Trans>
						These are the only things it writes, and only where the form has the field. Open the form, open the helper,
						paste, check, then fill. You attach the files and press submit yourself.
					</Trans>
				</p>
			</div>
			<dl className="grid">
				{sheet.fields.map((field) => (
					<div
						key={`${field.label}:${field.selector ?? field.question}`}
						className="grid gap-0.5 border-t border-line py-2"
					>
						<dt className="text-xs/4 font-medium text-ink-3">{fieldName(field.label)}</dt>
						<dd className="line-clamp-4 text-[13px]/[19px] [overflow-wrap:anywhere] whitespace-pre-wrap text-ink">
							{field.value}
						</dd>
					</div>
				))}
			</dl>
			{leftOut.length > 0 && (
				<p className="text-[13px]/[18px] text-warn-text">
					<Trans>
						Left for you to answer on the form, because {appName} never fills this kind of question: {skipped}
					</Trans>
				</p>
			)}
			<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
				<Button variant="secondary" className="w-fit" onClick={() => void copy()}>
					<Trans>Copy fill sheet</Trans>
				</Button>
				<a href="/capture-helper.zip" download className="text-sm font-medium text-accent-text">
					<Trans>Get the browser helper</Trans>
				</a>
			</div>
			{blocked && (
				<label className="grid gap-1 text-[13px]/[18px] text-ink-2">
					<Trans>Your browser blocked copying. Select this text and copy it.</Trans>
					<textarea
						readOnly
						value={JSON.stringify(sheet)}
						onFocus={(event) => event.target.select()}
						className="h-20 rounded border-[1.5px] border-outline bg-transparent p-2 text-xs/4"
					/>
				</label>
			)}
			<p className="text-xs/4 text-ink-3">
				<Trans>
					The sheet holds personal details and stops working after {FILL_SHEET_HOURS} hours. The helper is for desktop
					Chrome-based browsers, loaded unpacked, and hasn't had an outside review.
				</Trans>
			</p>
		</section>
	);
}
