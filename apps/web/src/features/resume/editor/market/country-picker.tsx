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
import { countryName, MAX_SEARCH_REGIONS, SEARCH_REGION_CODES } from "@reactive-resume/utils/region";
import { nextMarkets } from "./market-logic";
import {
	chipFieldClassName,
	fieldChipClassName,
	fieldChipRemoveClassName,
} from "@/features/career/knowledge/search-regions-field";

type Country = { value: string; label: string };

type CountryPickerProps = { value: readonly string[]; onChange: (next: string[]) => void; disabled?: boolean };

/** Up to three countries to check this resume against. Picking here changes this visit only, not the saved settings. */
export function CountryPicker({ value, onChange, disabled = false }: CountryPickerProps) {
	const { i18n } = useLingui();
	const labelId = useId();
	const { contains } = useFilter();
	const full = value.length >= MAX_SEARCH_REGIONS;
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
	const name = (code: string) => countryName(code, i18n.locale);

	const onPick = (picked: Country[]) => {
		const added = picked.find((country) => !value.includes(country.value));
		const removed = value.find((code) => !picked.some((country) => country.value === code));
		if (added) onChange(nextMarkets(value, { add: added.value }));
		else if (removed) onChange(nextMarkets(value, { remove: removed }));
	};

	return (
		<div role="group" aria-labelledby={labelId} className="grid content-start gap-1.5">
			<span id={labelId} className="text-[13px]/[18px] font-medium text-ink-2">
				<Trans>Countries to check this resume for</Trans>
			</span>
			<div className={chipFieldClassName}>
				{value.map((code) => {
					const country = name(code);
					return (
						<span key={code} className={fieldChipClassName}>
							{country}
							<button
								type="button"
								disabled={disabled}
								aria-label={t`Remove ${country}`}
								onClick={() => onChange(nextMarkets(value, { remove: code }))}
								className={fieldChipRemoveClassName}
							>
								<Icon name="x" size={14} />
							</button>
						</span>
					);
				})}
				{value.length === 0 && (
					<span className="px-1 text-sm text-ink-3">
						<Trans>None chosen</Trans>
					</span>
				)}
				<ComboboxRoot
					multiple
					items={countries}
					value={countries.filter((country) => value.includes(country.value))}
					onValueChange={onPick}
					itemToStringLabel={(country: Country) => country.label}
					isItemEqualToValue={(a: Country, b: Country) => a.value === b.value}
					filter={(country: Country, query: string) =>
						contains(country.label, query) || country.value === query.trim().toUpperCase()
					}
				>
					<ComboboxTrigger
						aria-label={t`Add a country`}
						disabled={disabled}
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
								<ComboboxItem key={country.value} value={country} disabled={full && !value.includes(country.value)}>
									{country.label}
								</ComboboxItem>
							)}
						</ComboboxList>
					</ComboboxContent>
				</ComboboxRoot>
			</div>
		</div>
	);
}
