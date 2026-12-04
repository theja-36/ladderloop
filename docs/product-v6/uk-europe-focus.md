# UK and Europe first

Owner's direction, 2026-12-04: LadderLoop focuses mainly on the UK and European countries. Other markets stay
configured but are not the priority. This is a plan; nothing below is done unless it says so. Steps 1 to 6 were built on 2026-12-04, with the gaps noted (see the end).

## Where things stand

| Area                                                  | UK                                                      | Europe                                                                                                              | Notes                                                               |
| ----------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Market settings (currency, CV term, internship words) | GB configured                                           | IE, DE, FR, NL, ES, IT, SE, CH configured                                                                           | No market is launched; none has a verified job source               |
| Resume conventions (Market tab)                       | GB                                                      | IE, DE, FR, NL, ES, IT, SE, CH                                                                                      | Rules are written down but no local reviewer has checked them       |
| Job sources                                           | Reed (built, off), Adzuna (built, off)                  | Adzuna covers several EU countries (built, off); Job Market Finland researched; Bundesagentur excluded by its terms | Each needs a key and written approval                               |
| Sponsor data                                          | Home Office register importer (built, no file imported) | None                                                                                                                | The Netherlands, Ireland and Denmark publish lists that could serve |
| Interface language                                    | English                                                 | German, French, Dutch, Spanish and Italian catalogs exist; many new strings untranslated                            | Translation quality is not reviewed                                 |
| Privacy (GDPR)                                        | Export, delete, owner-filtered data exist               | Same                                                                                                                | No privacy policy covering the new features; no EU hosting decision |

## Plan

### Without anyone else (code, can start now)

1. **Defaults:** onboarding and settings suggest the UK, Ireland and the EU countries first; the US, India, Australia,
   Canada and the UAE move under "Other countries". US-only features (USAJOBS, H-1B data) stay but are not shown
   unless a US country is chosen.
2. **More European markets:** add Belgium, Austria, Denmark, Finland, Norway, Poland, Portugal and Luxembourg to the
   market settings and the resume conventions (marked unreviewed, like the others).
3. **Sponsor data for Europe:** importers for the Netherlands IND public register of recognised sponsors, Ireland's
   list of companies issued employment permits, and Denmark's certified companies (fast-track) list, after reading
   each publisher's file format and terms.
4. **Visa facts, never decisions:** per country, the published salary thresholds and routes a student or graduate
   asks about (UK Skilled Worker and Graduate route, EU Blue Card per country), each with its source and date, shown
   as facts to check. Never "you are eligible".
5. **Europass CV:** a European CV layout option and EU-style section names in the Market tab.
6. **Job sources for Europe:** finish the European side of the Adzuna adapter (currencies per country), and build
   adapters for Job Market Finland and, if its terms allow, Arbeitnow. EURES needs a partnership, so it is research
   only.

### Needs you

- Keys and written approval: Adzuna (licence), Reed, Job Market Finland.
- A hosting region in the EU or UK, and a data-processing agreement with the host.
- A privacy policy and terms reviewed for UK GDPR and EU GDPR; a cookie notice check.
- Prices in GBP and EUR.
- Translators (or AI drafts with a native reviewer) for German, French, Dutch, Spanish and Italian.
- A local recruiter or careers adviser to check each country's CV conventions.

## Done, 2026-12-04

1. **UK and Europe first:** the target-country pickers (onboarding, settings, the resume Market tab) list the UK and
   European countries first, and offer one-tap picks (UK, Ireland, Germany, Netherlands, France, Spain, Sweden). Every
   other country stays available.
2. **Eight more markets:** Belgium, Austria, Denmark, Finland, Norway, Poland, Portugal and Luxembourg, with currency,
   salary period, CV term and internship words, and CV conventions in the Market tab (all unreviewed, each naming
   the neighbouring guidance it was written from; Poland's GDPR clause and the Europass option included).
3. **European sponsor lists:** importers for the Dutch IND public register (work) and Ireland's employment permits
   issued to companies. The import command now reads the .xlsx and saved .html files as published. Denmark's
   certified-companies list could not be found (its pages returned "not found"), so it is not built.
4. **Visa figures:** `packages/schema/src/visa-facts.ts`, shown on each listing in the UK, the Netherlands and Ireland:
   UK Skilled Worker (£41,700; £33,400 for new entrants) and Graduate visa length (2 years to 31 December 2026, 18
   months from 1 January 2027, 3 after a PhD); Dutch highly skilled migrant and EU Blue Card amounts for 2026; Irish
   Critical Skills and General permit salaries. Each cites its official page and the date read; pay is compared only
   in the same currency and period. Germany's page blocked automated reading, so no German figures are shown rather
   than figures from memory. Ireland's pages do not say from when their figures apply.
5. **Europass:** an option on the Market tab for EU and EEA countries that proposes Europass headings and order
   ("About me", "Work experience", "Education and training", "Language skills"), A4 and numeric dates, one change
   at a time. The Europass design itself stays on europass.europa.eu.
6. **European job sources:** Adzuna pay in each European site's currency; an Arbeitnow adapter (Germany and Europe,
   no key, commercial licence needed); Job Market Finland recorded in the registry with its terms, but not built
   because it needs KEHA credentials and a POST stream interface.

## More sources, 2026-12-04

Thirty UK and European sources were checked against their official pages; see `uk-europe-sources.md`. Five new
adapters were built (Find an apprenticeship, Jobicy, JobTech Sweden, Recruitee, Workable), all off until approved.
