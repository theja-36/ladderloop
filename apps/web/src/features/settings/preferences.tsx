import type { Theme } from "@/libs/theme";
import type { MessageDescriptor } from "@lingui/core";
import type { IconName } from "@reactive-resume/ui/components/icon";
import { msg, t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { useRouteContext } from "@tanstack/react-router";
import { useId, useMemo, useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Kbd } from "@reactive-resume/ui/components/kbd";
import { RadioGroup, RadioGroupItem } from "@reactive-resume/ui/components/radio-group";
import { Switch } from "@reactive-resume/ui/components/switch";
import { countryName, SEARCH_REGION_CODES } from "@reactive-resume/utils/region";
import { cn } from "@reactive-resume/utils/style";
import { SettingsRow, SettingsSection } from "./section";
import { useSaveAccountField } from "./use-save-account-field";
import { deviceTimeZone, useSaveTimezone } from "./use-save-timezone";
import { List, ListRow } from "@/components/calm/list-row";
import { Combobox } from "@/components/ui/combobox";
import { InstallSetting } from "@/features/install/install-setting";
import { PushSetting } from "@/features/install/push-setting";
import { useShortcutSettings } from "@/features/keyboard-shortcuts/settings";
import { showKeyboardShortcuts } from "@/features/keyboard-shortcuts/store";
import { LocaleCombobox } from "@/features/locale/combobox";
import { useTheme } from "@/features/theme/provider";
import { themeMap } from "@/libs/theme";

const THEMES: Array<{ value: Theme; icon: IconName; note: MessageDescriptor }> = [
	{ value: "light", icon: "sun", note: msg`Always light` },
	{ value: "dark", icon: "moon", note: msg`Always dark` },
	{ value: "system", icon: "circle-half", note: msg`Follows your device` },
];

export function PreferencesSettings() {
	const languageId = useId();
	const timezoneId = useId();
	const residenceId = useId();

	return (
		<>
			<SettingsSection title={<Trans>Appearance</Trans>}>
				<ThemeTiles />
				<p className="pt-2.5 text-[13px]/[18px] text-ink-3">
					<Trans>Resumes and letters always show on white paper, whatever the theme.</Trans>
				</p>
			</SettingsSection>

			<SettingsSection title={<Trans>Language and time</Trans>}>
				<List>
					<SettingsRow
						title={
							<label htmlFor={languageId} className="block">
								<Trans>Language</Trans>
							</label>
						}
						description={<Trans>Menus, buttons and account emails. Each resume sets its own language in Design.</Trans>}
					>
						<LocaleCombobox id={languageId} aria-label={t`Interface language`} className={pickerClassName} />
					</SettingsRow>
					<TimezoneSetting id={timezoneId} />
					<ResidenceCountrySetting id={residenceId} />
				</List>
			</SettingsSection>

			{/* Touch screens have no shortcut help to open, so the setting would only add noise there. */}
			<SettingsSection title={<Trans>Keyboard</Trans>} className="pointer-coarse:hidden">
				<List>
					<ShortcutsRow />
					<ListRow
						render={<button type="button" onClick={(event) => showKeyboardShortcuts(event.currentTarget)} />}
						title={<Trans>All shortcuts</Trans>}
						trailing={<Kbd>?</Kbd>}
						caret
					/>
				</List>
			</SettingsSection>

			<InstallSetting />
			<PushSetting />
		</>
	);
}

const pickerClassName = "w-[232px] max-sm:w-full";

/** Single-key shortcuts: the whole row is the switch's label. */
function ShortcutsRow() {
	const id = useId();
	const { characterShortcuts, setCharacterShortcuts } = useShortcutSettings();
	return (
		<SettingsRow
			title={
				<label htmlFor={id} className="block">
					<Trans>Single-key shortcuts</Trans>
				</label>
			}
			description={
				<Trans>
					Keys such as <Kbd>?</Kbd> <Kbd>N</Kbd> <Kbd>/</Kbd> and <Kbd>1</Kbd>–<Kbd>4</Kbd> for the editor's modes,
					outside text fields. Turn off if you use speech input.
				</Trans>
			}
		>
			<Switch id={id} checked={characterShortcuts} onCheckedChange={setCharacterShortcuts} />
		</SettingsRow>
	);
}

// Browsers list canonical zones only: UTC, the default for older accounts, and aliases a device reports are missing.
const timeZones = Intl.supportedValuesOf("timeZone");
const timeZoneOptions = (current: string, locale: string) =>
	(timeZones.includes(current) ? timeZones : [...timeZones, current].sort()).map((zone) => {
		const name = zone.replaceAll("_", " ");
		const offset = new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: "shortOffset" })
			.formatToParts(new Date())
			.find((part) => part.type === "timeZoneName")
			?.value.replace(/^GMT/, "UTC")
			.replace(/^UTC$/, "UTC+0");
		return {
			value: zone,
			textValue: name,
			keywords: [zone],
			label: (
				<>
					<span className="min-w-0 flex-1 truncate">{name}</span>
					<span className="ms-auto text-xs text-ink-3">{offset}</span>
				</>
			),
		};
	});

/** The account's timezone, which interview times, reminders and schedules use. Saved as soon as it's chosen. */
function TimezoneSetting({ id }: { id: string }) {
	const { i18n } = useLingui();
	const { session } = useRouteContext({ strict: false });
	const saved = session?.user.timezone ?? "UTC";
	const [value, setValue] = useState(saved);
	const device = deviceTimeZone();
	const options = useMemo(() => timeZoneOptions(value, i18n.locale), [value, i18n.locale]);
	const saveTimezone = useSaveTimezone();

	const save = async (timezone: string) => {
		const previous = value;
		setValue(timezone);
		if (!(await saveTimezone(timezone))) setValue(previous);
	};

	return (
		<SettingsRow
			title={
				<label htmlFor={id} className="block">
					<Trans>Timezone</Trans>
				</label>
			}
			description={<Trans>Interview times, reminders and schedules use it.</Trans>}
		>
			<Combobox
				id={id}
				aria-label={t`Timezone`}
				className={pickerClassName}
				showClear={false}
				options={options}
				footer={
					device &&
					device !== value && (
						<Button
							variant="ghost"
							className="h-auto w-full justify-start gap-2 px-2.5 py-2 text-start font-normal"
							onClick={() => void save(device)}
						>
							<Icon name="desktop" size={18} />
							<span>
								<Trans>Use this device's timezone</Trans>
								<span className="block text-xs text-ink-3">{device}</span>
							</span>
						</Button>
					)
				}
				value={value}
				placeholder={t`Search timezones`}
				emptyMessage={t`No timezone matches.`}
				onValueChange={(zone) => zone && zone !== value && void save(zone)}
			/>
		</SettingsRow>
	);
}

/**
 * The country the user lives in. Separate from the countries they want to work in (Career → Preferences), the
 * interface language, the timezone and billing: changing it changes none of those (docs/decisions.md D-009).
 */
function ResidenceCountrySetting({ id }: { id: string }) {
	const { i18n } = useLingui();
	const { session } = useRouteContext({ strict: false });
	const saved = session?.user.residenceCountry ?? null;
	const [value, setValue] = useState<string | null>(saved);
	const save = useSaveAccountField();
	const options = useMemo(
		() =>
			SEARCH_REGION_CODES.map((code) => ({ value: code, label: countryName(code, i18n.locale) })).sort((a, b) =>
				a.label.localeCompare(b.label, i18n.locale),
			),
		[i18n.locale],
	);

	const choose = async (code: string | null) => {
		if (code === value) return;
		const previous = value;
		setValue(code);
		const ok = await save({ residenceCountry: code }, t`Couldn't save the country you live in. Try again.`);
		if (!ok) setValue(previous);
	};

	return (
		<SettingsRow
			title={
				<label htmlFor={id} className="block">
					<Trans>Country you live in</Trans>
				</label>
			}
			description={<Trans>Separate from the countries you want to work in, your language and your timezone.</Trans>}
		>
			<Combobox
				id={id}
				aria-label={t`Country you live in`}
				className={pickerClassName}
				options={options}
				value={value}
				placeholder={t`Choose a country`}
				emptyMessage={t`No country matches.`}
				onValueChange={(code) => void choose(code ?? null)}
			/>
		</SettingsRow>
	);
}

/** Light, Dark and System as three tiles with what each does; the choice applies at once. */
function ThemeTiles() {
	const { i18n } = useLingui();
	const { theme, setTheme } = useTheme();
	const id = useId();

	return (
		<RadioGroup
			aria-label={t`Theme`}
			value={theme}
			onValueChange={(value) => setTheme(value as Theme)}
			className="grid grid-cols-3 gap-3"
		>
			{THEMES.map((option) => {
				const checked = theme === option.value;
				return (
					<label
						key={option.value}
						htmlFor={`${id}-${option.value}`}
						className={cn(
							"group/theme flex min-w-0 cursor-pointer items-center gap-3 rounded-xl bg-raised py-3.5 ps-3.5 pe-3.5 shadow-[inset_0_0_0_1px_var(--line-2)] transition-[background-color,box-shadow,translate] duration-(--d2) ease-(--ease) hover:-translate-y-px hover:bg-hover has-focus-visible:outline-2 has-focus-visible:outline-ink motion-reduce:hover:translate-y-0 max-sm:flex-wrap max-sm:gap-2 max-sm:p-3 dark:bg-surface",
							checked && "bg-accent-soft shadow-[inset_0_0_0_2px_var(--accent)] hover:bg-accent-soft",
						)}
					>
						<ThemeSwatch theme={option.value} />
						{/* Phones: icon and radio share the top row, the name gets the tile's full width below. */}
						<span className="flex min-w-0 flex-1 flex-col max-sm:order-last max-sm:basis-full">
							<span className="text-sm/5 font-semibold wrap-break-word hyphens-auto text-ink">
								{i18n.t(themeMap[option.value])}
							</span>
							<span className={cn("text-[13px]/[18px] max-sm:hidden", checked ? "text-ink-2" : "text-ink-3")}>
								{i18n.t(option.note)}
							</span>
						</span>
						<RadioGroupItem id={`${id}-${option.value}`} value={option.value} className="max-sm:ms-auto" />
					</label>
				);
			})}
		</RadioGroup>
	);
}

// A theme's desk and paper, as fixed colours: the swatch shows the theme, whichever one is on.
const SWATCH = {
	light: { desk: "#fbf8f1", paper: "#ffffff", line: "#14110d", ink: "#14110d" },
	dark: { desk: "#14110d", paper: "#25201a", line: "#f6f0e2", ink: "#f6f0e2" },
} as const;

function SwatchHalf({ colors }: { colors: (typeof SWATCH)[keyof typeof SWATCH] }) {
	return (
		<span className="flex h-full flex-1 items-end ps-1.5" style={{ background: colors.desk }}>
			<span
				className="flex h-[70%] w-full flex-col gap-[3px] rounded-ss-[4px] px-1.5 pt-1.5"
				style={{ background: colors.paper, boxShadow: `inset 0 0 0 1px ${colors.line}` }}
			>
				<span className="h-[3px] w-3/5 rounded-full bg-[#ffcf3f]" />
				<span className="h-0.5 w-4/5 rounded-full" style={{ background: colors.ink, opacity: 0.45 }} />
				<span className="h-0.5 w-3/5 rounded-full" style={{ background: colors.ink, opacity: 0.45 }} />
			</span>
		</span>
	);
}

/** A tiny window in the theme's colours; System shows both, split down the middle. Decorative. */
function ThemeSwatch({ theme }: { theme: Theme }) {
	return (
		<span
			aria-hidden="true"
			className="flex h-9 w-12 shrink-0 overflow-hidden rounded-lg shadow-[0_0_0_1.5px_var(--outline),2px_2px_0_var(--sticker)] transition-[rotate] duration-(--d2) ease-(--ease-spring) group-hover/theme:-rotate-3"
		>
			{theme !== "dark" && <SwatchHalf colors={SWATCH.light} />}
			{theme !== "light" && <SwatchHalf colors={SWATCH.dark} />}
		</span>
	);
}
