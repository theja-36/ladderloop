/** A stated calendar date (YYYY-MM-DD) shown as written, never shifted by the reader's time zone. */
export const calendarDate = (date: string, locale: string) =>
	new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));

export const instantDate = (iso: string, locale: string) =>
	new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(iso));
