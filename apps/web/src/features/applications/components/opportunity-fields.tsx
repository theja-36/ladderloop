import type { OpportunityForm, OpportunityIssue } from "../opportunity";
import { i18n } from "@lingui/core";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useId, useMemo } from "react";
import { EMPLOYMENT_TYPES, SALARY_PERIODS, WORK_ARRANGEMENTS } from "@reactive-resume/schema/applications/opportunity";
import { Input } from "@reactive-resume/ui/components/input";
import { Label } from "@reactive-resume/ui/components/label";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { SegmentedControl, SegmentedControlItem } from "@reactive-resume/ui/components/segmented-control";
import { countryName, SEARCH_REGION_CODES } from "@reactive-resume/utils/region";
import { DateField } from "./date-field";
import { CoverageNote } from "@/features/career/knowledge/coverage-note";

type Props = {
	value: OpportunityForm;
	onChange: (next: OpportunityForm) => void;
	issues?: readonly OpportunityIssue[];
	/** Show a nudge when the posting text mentions an internship but the kind is still Job. */
	suggestInternship?: boolean;
	disabled?: boolean;
};

const currencyCodes = (): string[] => {
	try {
		return Intl.supportedValuesOf("currency");
	} catch {
		return ["EUR", "GBP", "INR", "USD"];
	}
};

function Field({
	label,
	error,
	children,
}: {
	label: string;
	error?: string | undefined;
	children: (id: string) => React.ReactNode;
}) {
	const id = useId();
	return (
		<div className="grid min-w-0 gap-1.5">
			<Label htmlFor={id}>{label}</Label>
			{children(id)}
			{error && (
				<p role="alert" className="text-destructive text-xs">
					{error}
				</p>
			)}
		</div>
	);
}

/**
 * Job or internship, country, arrangement, type, deadline and pay. Every choice starts at "Not stated": lol fills in
 * only what the person enters. Pay always carries its own currency and period and is never converted.
 */
export function OpportunityFields({ value, onChange, issues = [], suggestInternship, disabled }: Props) {
	const set = <K extends keyof OpportunityForm>(key: K, next: OpportunityForm[K]) =>
		onChange({ ...value, [key]: next });
	const locale = i18n.locale;
	const countries = useMemo(
		() =>
			SEARCH_REGION_CODES.map((code) => ({ code, name: countryName(code, locale) })).sort((a, b) =>
				a.name.localeCompare(b.name, locale),
			),
		[locale],
	);
	const currencies = useMemo(() => {
		let names: Intl.DisplayNames | null = null;
		try {
			names = new Intl.DisplayNames([locale], { type: "currency" });
		} catch {
			names = null;
		}
		return currencyCodes().map((code) => ({ code, name: names?.of(code) ?? code }));
	}, [locale]);
	const has = (issue: OpportunityIssue) => issues.includes(issue);
	const notStated = t`Not stated`;
	const arrangementLabel: Record<string, string> = {
		onsite: t`On-site`,
		hybrid: t`Hybrid`,
		remote: t`Remote`,
	};
	const typeLabel: Record<string, string> = {
		"full-time": t`Full-time`,
		"part-time": t`Part-time`,
		contract: t`Contract`,
		temporary: t`Temporary`,
		apprenticeship: t`Apprenticeship`,
		other: t`Other`,
	};
	const periodLabel: Record<string, string> = {
		hour: t`per hour`,
		day: t`per day`,
		week: t`per week`,
		month: t`per month`,
		year: t`per year`,
	};

	return (
		<fieldset className="grid gap-[18px]" disabled={disabled} data-testid="opportunity-fields">
			<legend className="sr-only">
				<Trans>Job or internship details</Trans>
			</legend>

			<div className="grid gap-1.5">
				<span className="text-sm font-medium" id="opportunity-kind-label">
					<Trans>This is a</Trans>
				</span>
				<SegmentedControl
					aria-labelledby="opportunity-kind-label"
					value={value.kind}
					onValueChange={(next) => next && set("kind", next === "internship" ? "internship" : "job")}
				>
					<SegmentedControlItem value="job">
						<Trans>Job</Trans>
					</SegmentedControlItem>
					<SegmentedControlItem value="internship">
						<Trans>Internship</Trans>
					</SegmentedControlItem>
				</SegmentedControl>
				{suggestInternship && value.kind === "job" && (
					<p className="text-xs text-ink-3">
						<Trans>The text mentions an internship.</Trans>{" "}
						<button type="button" className="underline" onClick={() => set("kind", "internship")}>
							<Trans>Mark it as an internship</Trans>
						</button>
					</p>
				)}
			</div>

			<div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
				<Field label={t`Country of the role`}>
					{(id) => (
						<NativeSelect id={id} value={value.country} onChange={(event) => set("country", event.target.value)}>
							<option value="">{notStated}</option>
							{countries.map(({ code, name }) => (
								<option key={code} value={code}>
									{name}
								</option>
							))}
						</NativeSelect>
					)}
				</Field>
				<Field label={t`Work arrangement`}>
					{(id) => (
						<NativeSelect
							id={id}
							value={value.arrangement}
							onChange={(event) => set("arrangement", event.target.value as OpportunityForm["arrangement"])}
						>
							<option value="">{notStated}</option>
							{WORK_ARRANGEMENTS.map((option) => (
								<option key={option} value={option}>
									{arrangementLabel[option]}
								</option>
							))}
						</NativeSelect>
					)}
				</Field>
			</div>

			{value.country && <CoverageNote countries={[value.country]} />}

			<div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
				<Field label={t`Employment type`}>
					{(id) => (
						<NativeSelect
							id={id}
							value={value.employmentType}
							onChange={(event) => set("employmentType", event.target.value as OpportunityForm["employmentType"])}
						>
							<option value="">{notStated}</option>
							{EMPLOYMENT_TYPES.map((option) => (
								<option key={option} value={option}>
									{typeLabel[option]}
								</option>
							))}
						</NativeSelect>
					)}
				</Field>
				<Field label={t`Application deadline`} error={has("deadline") ? t`Enter a real date.` : undefined}>
					{(id) => (
						<DateField id={id} value={value.deadline} onChange={(event) => set("deadline", event.target.value)} />
					)}
				</Field>
			</div>

			<div className="grid gap-1.5">
				<span className="text-sm font-medium">
					<Trans>Pay as stated in the posting</Trans>
				</span>
				<div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
					<Field label={t`Minimum`} error={has("min") ? t`Enter a number, or clear the pay fields.` : undefined}>
						{(id) => (
							<Input
								id={id}
								inputMode="decimal"
								autoComplete="off"
								value={value.payMin}
								aria-invalid={has("min") || has("range") || undefined}
								onChange={(event) => set("payMin", event.target.value)}
							/>
						)}
					</Field>
					<Field
						label={t`Maximum`}
						error={
							has("max") ? t`Enter a number.` : has("range") ? t`The maximum can't be below the minimum.` : undefined
						}
					>
						{(id) => (
							<Input
								id={id}
								inputMode="decimal"
								autoComplete="off"
								value={value.payMax}
								aria-invalid={has("max") || has("range") || undefined}
								onChange={(event) => set("payMax", event.target.value)}
							/>
						)}
					</Field>
					<Field label={t`Currency`} error={has("currency") ? t`Choose the currency the pay is stated in.` : undefined}>
						{(id) => (
							<NativeSelect
								id={id}
								value={value.payCurrency}
								onChange={(event) => set("payCurrency", event.target.value)}
							>
								<option value="">{notStated}</option>
								{currencies.map(({ code, name }) => (
									<option key={code} value={code}>
										{code} · {name}
									</option>
								))}
							</NativeSelect>
						)}
					</Field>
					<Field label={t`Period`} error={has("period") ? t`Choose hourly, monthly, yearly…` : undefined}>
						{(id) => (
							<NativeSelect
								id={id}
								value={value.payPeriod}
								onChange={(event) => set("payPeriod", event.target.value as OpportunityForm["payPeriod"])}
							>
								<option value="">{notStated}</option>
								{SALARY_PERIODS.map((option) => (
									<option key={option} value={option}>
										{periodLabel[option]}
									</option>
								))}
							</NativeSelect>
						)}
					</Field>
				</div>
				<p className="text-xs text-ink-3">
					<Trans>Leave blank when the posting doesn't say. Amounts are never converted between currencies.</Trans>
				</p>
			</div>
		</fieldset>
	);
}
