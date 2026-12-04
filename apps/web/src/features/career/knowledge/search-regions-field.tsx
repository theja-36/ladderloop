import type { SearchRegionsAction } from "@reactive-resume/utils/region";
import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { useId, useMemo } from "react";
import { focusFirst } from "@reactive-resume/schema/markets";
import {
	ComboboxContent,
	ComboboxEmpty,
	ComboboxInput,
	ComboboxItem,
	ComboboxList,
	ComboboxRoot,
	ComboboxTrigger,
	useFilter,
} from "@reactive-resume/ui/components/combobox";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Input } from "@reactive-resume/ui/components/input";
import {
	countryName,
	MAX_SEARCH_REGIONS,
	nextSearchRegions,
	SEARCH_REGION_CODES,
	shownSearchRegions,
} from "@reactive-resume/utils/region";
import { CoverageNote } from "./coverage-note";

/** One-tap suggestions while nothing fills the field: the UK first, then the European markets students ask for most. */
const SUGGESTED = ["GB", "IE", "DE", "NL", "FR", "ES", "SE"];

type Country = { value: string; label: string };

/** A field holding chips (C6): shared with the role, place and tag fields. */
export const chipFieldClassName =
	"flex min-h-10 flex-wrap items-center gap-1.5 rounded-md border-[1.5px] border-control-border bg-raised px-[5px] py-1 transition-[border-color,box-shadow] duration-quick focus-within:border-outline focus-within:shadow-[0_0_0_3px_var(--accent-soft)]";
export const fieldChipClassName =
	"flex h-7 items-center gap-1.5 rounded-sm bg-sunken ps-2.5 pe-1.5 text-[13px]/[18px] font-medium text-ink";
export const fieldChipRemoveClassName =
	"touch-target relative flex size-3.5 items-center justify-center rounded-xs text-ink-3 transition-colors duration-quick hover:text-ink";

export type SearchRegionsFieldProps = {
	value: string[] | null | undefined;
	onChange: (next: string[]) => void;
};

/**
 * Target employment countries: up to three, chosen by the user. Never filled in from the time zone, locale or country
 * of residence (docs/decisions.md D-009); with none chosen, searches aren't limited to a country.
 */
export function SearchRegionsField({ value, onChange }: SearchRegionsFieldProps) {
	const { i18n } = useLingui();
	const labelId = useId();
	const { contains } = useFilter();
	const shown = shownSearchRegions(value);
	const full = shown.codes.length >= MAX_SEARCH_REGIONS;

	// The UK and Europe first (LadderLoop's focus), then every other country; each part in alphabetical order.
	const countries = useMemo(
		() =>
			focusFirst(
				SEARCH_REGION_CODES.map((code) => ({ value: code, label: countryName(code, i18n.locale) })).sort((a, b) =>
					a.label.localeCompare(b.label, i18n.locale),
				),
				(country) => country.value,
			),
		[i18n.locale],
	);
	const suggested = SUGGESTED.filter((code) => !shown.codes.includes(code)).slice(0, 5);
	const name = (code: string) => countryName(code, i18n.locale);

	const apply = (action: SearchRegionsAction) => {
		const next = nextSearchRegions(shown.codes, action);
		if (next !== shown.codes) onChange(next);
	};

	const onPick = (picked: Country[]) => {
		const added = picked.find((country) => !shown.codes.includes(country.value));
		const removed = shown.codes.find((code) => !picked.some((country) => country.value === code));
		if (added) apply({ type: "add", code: added.value });
		else if (removed) apply({ type: "remove", code: removed });
	};

	return (
		<>
			<div role="group" aria-labelledby={labelId} className="grid content-start gap-1.5">
				<span id={labelId} className="text-[13px]/[18px] font-medium text-ink-2">
					<Trans>Countries you want to work in</Trans>
				</span>
				<div className={chipFieldClassName}>
					{shown.codes.map((code) => {
						const country = name(code);
						return (
							<span key={code} className={fieldChipClassName}>
								{country}
								<button
									type="button"
									aria-label={t`Remove ${country}`}
									onClick={() => apply({ type: "remove", code })}
									className={fieldChipRemoveClassName}
								>
									<Icon name="x" size={14} />
								</button>
							</span>
						);
					})}
					{shown.codes.length === 0 && (
						<span className="px-1 text-sm text-ink-3">
							{shown.chosen ? <Trans>Anywhere</Trans> : <Trans>Not chosen yet</Trans>}
						</span>
					)}
					<ComboboxRoot
						multiple
						items={countries}
						value={countries.filter((country) => shown.codes.includes(country.value))}
						onValueChange={onPick}
						itemToStringLabel={(country: Country) => country.label}
						isItemEqualToValue={(a: Country, b: Country) => a.value === b.value}
						filter={(country: Country, query: string) =>
							contains(country.label, query) || country.value === query.trim().toUpperCase()
						}
					>
						<ComboboxTrigger
							aria-label={t`Add a country`}
							className="flex h-7 items-center gap-1.5 rounded-sm border border-dashed border-line-2 px-[9px] text-[13px]/[18px] font-medium text-ink transition-colors duration-quick hover:bg-hover [&>[data-slot=icon]:last-child]:hidden"
						>
							<Icon name="plus" size={14} className="text-ink-3" />
							<Trans>Add a country</Trans>
						</ComboboxTrigger>
						<ComboboxContent aria-label={t`Countries`}>
							<ComboboxInput
								placeholder={t`Search countries`}
								render={<Input className="border-none focus-visible:border-none focus-visible:ring-0" />}
							/>
							<ComboboxEmpty>
								<Trans>No country matches.</Trans>
							</ComboboxEmpty>
							<ComboboxList>
								{(country: Country) => (
									<ComboboxItem
										key={country.value}
										value={country}
										disabled={full && !shown.codes.includes(country.value)}
									>
										{country.label}
									</ComboboxItem>
								)}
							</ComboboxList>
						</ComboboxContent>
					</ComboboxRoot>
				</div>
			</div>
			{!full && suggested.length > 0 && (
				<div
					className="flex flex-wrap items-center gap-1.5 sm:col-span-2"
					aria-label={t`Suggested countries`}
					role="group"
				>
					<span className="text-xs/4 text-ink-3">
						<Trans>Popular:</Trans>
					</span>
					{suggested.map((code) => (
						<button
							key={code}
							type="button"
							onClick={() => apply({ type: "add", code })}
							className="flex h-7 items-center gap-1 rounded-sm border border-line-2 px-2 text-[13px]/[18px] font-medium text-ink transition-colors duration-quick hover:bg-hover"
						>
							<Icon name="plus" size={12} className="text-ink-3" />
							{name(code)}
						</button>
					))}
				</div>
			)}
			{/* Under both fields of the row it sits in: it explains the pair. */}
			<p className="flex flex-wrap items-center gap-x-1 text-xs/4 text-ink-3 sm:col-span-2">
				<Trans>
					Up to three. Searches look for work in these countries; with none, they aren't limited to a country. This is
					separate from where you live.
				</Trans>
			</p>
			<CoverageNote countries={shown.codes} className="sm:col-span-2" />
		</>
	);
}
