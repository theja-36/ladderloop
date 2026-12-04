import type { Check, LinkedInSection } from "@reactive-resume/resume/linkedin-coach";
import type { CoachQuestion, MarketNote, ProposalWhy, Todo } from "@reactive-resume/resume/linkedin-coach-plans";
import { t } from "@lingui/core/macro";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";

/**
 * Every word the LinkedIn coach shows. The pure logic returns codes and numbers; the words live here so each goes
 * through Lingui. A reason says what was seen and why it matters in plain terms, and never claims what LinkedIn does
 * with a profile: no ranking, no reach, no promise of views, interviews or offers.
 */

export const sectionName = (section: LinkedInSection) =>
	({
		headline: t`Headline`,
		about: t`About`,
		experience: t`Experience`,
		skills: t`Skills`,
		education: t`Education`,
		featured: t`Featured and links`,
		photo: t`Photo and banner`,
		url: t`Custom web address`,
		settings: t`Location and Open to work`,
	})[section];

const num = (value: string | number | undefined) => Number(value ?? 0);
const str = (value: string | number | undefined) => String(value ?? "");

/** One plain sentence for a check: what passed, or what to look at and why. */
export function checkReason(check: Check): string {
	const p = check.params;
	switch (check.code) {
		case "headline.present":
			return check.ok
				? t`You have a headline.`
				: t`There is no headline. Without one, LinkedIn shows only your latest job title.`;
		case "headline.length":
			return check.ok
				? t`The headline is ${num(p.length)} characters, a good length.`
				: num(p.length) > num(p.max)
					? t`The headline is ${num(p.length)} characters, over the ${num(p.max)} that LinkedIn allows.`
					: t`The headline is ${num(p.length)} characters. A little more room lets you say what you do and for whom.`;
		case "headline.role":
			return check.ok
				? t`The headline names the kind of role you are aiming for.`
				: t`The headline does not name a role like "${str(p.role)}", which is on your saved targets. Say it only if it is true of you.`;
		case "headline.keywords":
			return check.ok
				? t`The headline uses words your saved postings use.`
				: t`The headline uses few of the words your saved postings share. Add one only if it describes you.`;
		case "headline.jargon":
			return check.ok
				? t`No filler words in the headline.`
				: t`Filler words in the headline (${str(p.terms)}) say little. Say what you do instead.`;
		case "headline.shouting":
			return check.ok
				? t`The headline is in normal capitals.`
				: t`Most of the headline is in capitals, which is harder to read.`;
		case "about.present":
			return check.ok
				? t`You have an About section.`
				: t`The About section is empty. It is the one place to say in your own words who you are.`;
		case "about.length":
			return check.ok
				? t`The About is ${num(p.words)} words, enough to say something.`
				: num(p.length) > num(p.max)
					? t`The About is ${num(p.length)} characters, over the ${num(p.max)} LinkedIn allows.`
					: t`The About is only ${num(p.words)} words. Around 60 or more lets a reader learn what you do and what you want next.`;
		case "about.opening":
			return check.ok
				? t`The first lines, which show before "see more", say who you are.`
				: t`Only the first lines show before "see more". Open with what you do and what you are aiming for, not "I am a passionate...".`;
		case "about.voice":
			return check.ok
				? t`It is written in the first person, which suits an About.`
				: t`The About is not in the first person. Most people write it as "I", which reads as a person, not a brochure.`;
		case "about.figures":
			return check.ok
				? t`The About has at least one figure.`
				: t`There is no figure in the About. If you have a true number (a count, a share, a size), one is worth adding. If not, leave it out.`;
		case "about.keywords":
			return check.ok
				? t`The About uses words your saved postings use.`
				: t`The About uses few of the words your saved postings share. Work one in only where it is true of you.`;
		case "about.jargon":
			return check.ok
				? t`No filler words in the About.`
				: t`Filler words in the About (${str(p.terms)}) say little. A concrete example does more.`;
		case "about.repeats":
			return check.ok
				? t`Nothing is repeated in the About.`
				: t`Something is said more than once: "${str(p.phrase).slice(0, 60)}". Say it once.`;
		case "about.paragraphs":
			return check.ok
				? t`The About is easy to scan.`
				: t`The About is one long block. A blank line between two or three short paragraphs is easier to read.`;
		case "experience.none":
			return t`No experience entries were found. If you have none yet, projects, volunteering and coursework can go in their own sections.`;
		case "experience.sameText":
			return check.ok
				? t`No sentence is copied between jobs.`
				: t`The same sentence appears under more than one job. Each role is better with its own words.`;
		case "experience.described":
			return check.ok
				? t`The entry has a description.`
				: num(p.length) === 0
					? t`There is no description.`
					: t`The description is short. Two or three lines on what you did and what came of it is enough.`;
		case "experience.figures":
			return check.ok
				? t`The entry has a figure.`
				: t`No figure here. If you know a true number for this work, add it; ${appName} will not make one up.`;
		case "experience.jargon":
			return check.ok ? t`No filler words in the entry.` : t`Filler words (${str(p.terms)}) say little.`;
		case "experience.repeats":
			return check.ok ? t`Nothing is repeated in the entry.` : t`Something is said more than once in this entry.`;
		case "experience.keywords":
			return check.ok
				? t`The entry uses words your saved postings use.`
				: t`The entry uses none of the words your saved postings share. Add one only where it is true.`;
		case "skills.count":
			return check.ok
				? t`You list ${num(p.count)} skills.`
				: t`You list ${num(p.count)} skills. Five or more that you can back up helps people find and read you.`;
		case "skills.coverage":
			return check.ok
				? t`Your skills include terms your saved postings share.`
				: t`Few of the skills in your saved postings are in your list. Add one only if you can back it up.`;
		case "skills.duplicates":
			return check.ok ? t`No skill is listed twice.` : t`A skill is listed more than once.`;
		case "skills.tooMany":
			return check.ok
				? t`The skills list fits LinkedIn's limit.`
				: t`LinkedIn allows ${num(p.max)} skills. Keep the ones you would want asked about.`;
		case "education.present":
			return check.ok
				? t`You have an education entry.`
				: t`No education entry. For a student or early career profile, this is often what people look at first.`;
		case "education.complete":
			return check.ok ? t`Each school has a degree or course.` : t`A school has no degree or course named.`;
		case "education.detail":
			return check.ok
				? t`An education entry says something about what you did there.`
				: t`Add a line about coursework, a project or activities, as long as it is true.`;
		case "featured.some":
			return check.ok
				? t`Featured has ${num(p.count)} items.`
				: t`Featured is empty. A link to your best work, a project or a post gives a reader something to open.`;
		case "featured.several":
			return check.ok ? t`Featured has several items.` : t`Three items in Featured give a fuller picture than one.`;
		case "photo.photo":
			return check.ok
				? t`You have a profile photo.`
				: t`No profile photo. Many people prefer to open a profile that shows a person. It is your choice, and conventions differ by country.`;
		case "photo.clear":
			return check.ok ? t`Your photo is clear and recent.` : t`Check that the photo is clear, recent and just you.`;
		case "photo.banner":
			return check.ok
				? t`You have a banner.`
				: t`A banner is optional. A plain one with your field or a line about what you do works.`;
		case "url.present":
			return check.ok
				? t`We have your profile address.`
				: t`Paste your profile address (linkedin.com/in/...) so we can check it.`;
		case "url.custom":
			return check.ok
				? t`Your address reads as a name.`
				: t`Your address ends in a run of characters LinkedIn made up ("${str(p.handle)}"). You can choose a plain one from Edit public profile and URL.`;
		case "url.short":
			return check.ok
				? t`Your address is short.`
				: t`Your address is ${num(p.length)} characters. A shorter one is easier to put on a resume.`;
		case "settings.location":
			return check.ok ? t`Your location is set.` : t`No location. Employers often search and filter by place.`;
		case "settings.locationMatch":
			return check.ok
				? t`Your location matches a place you want to work.`
				: t`Your location does not match a place you want to work, like "${str(p.wanted)}". That can be right; check that it is what you mean.`;
		case "settings.openToWork":
			return check.ok
				? t`You checked your Open to work setting.`
				: t`Look at your Open to work setting and decide who may see it. Only you can see and change it on LinkedIn.`;
	}
}

export const whyProposal = (why: ProposalWhy, reasonText?: string) =>
	({
		"headline.fromResume": t`Built from the position and skills on your resume.`,
		"headline.student": t`Built from your education and skills on your resume, and a role you saved as a target.`,
		"headline.target": t`Built from a role you saved as a target.`,
		"about.fromResume": t`Built from your resume summary, your strongest lines and your skills. Edit it into your own voice.`,
		"experience.fromResume": t`The description on your resume for this employer. Your LinkedIn entry is shorter or has no figures.`,
		"skills.fromResume": t`Skills on your resume that your LinkedIn list is missing.`,
		"skills.listing": t`Skills on your resume that your LinkedIn list is missing, including some your saved postings ask for.`,
		"education.fromResume": t`The school on your resume. Your LinkedIn has none.`,
		ai: reasonText ? t`Suggested by your AI model: ${reasonText}` : t`Suggested by your AI model.`,
	})[why];

export function questionText(question: CoachQuestion): string {
	switch (question.code) {
		case "metric.entry":
			return t`Is there a true number for ${question.params.entry ?? ""}? A count, a share, a time saved. Leave it out if you do not know one.`;
		case "metric.about":
			return t`Is there one true number you could put in your About? Leave it out if not.`;
		case "who.about":
			return t`Your resume has no summary. In a sentence, who are you and what are you aiming for? Write it in your own words.`;
		case "outcome.entry":
			return t`What changed because of this work?`;
	}
}

export function marketNote(note: MarketNote): string {
	const p = note.params;
	switch (note.code) {
		case "spelling":
			return p.variant === "uk"
				? t`Recruiters here usually expect UK English spelling.`
				: t`Recruiters here usually expect US English spelling.`;
		case "term":
			return t`Here a resume is called a "${str(p.local)}" (${str(p.english)}). Your Experience section is read like one, so keep it as factual.`;
		case "photo":
			return t`A photo on a resume here is "${str(p.level)}". LinkedIn is not a resume, so this is only a hint about local habits.`;
		case "personal":
			return t`Details such as ${str(p.details)} are usually left off here. Keep them off LinkedIn too.`;
		case "summary":
			return t`A resume summary here is usually under ${num(p.words)} words. Your About can be longer, but make its first lines that tight.`;
		case "authorization":
			return t`Saying you can work in the country is "${str(p.level)}" here. Write it only if it is true and you want to.`;
		case "linkedin":
			return t`Putting a LinkedIn address on a resume is "${str(p.level)}" here.`;
	}
}

/** What a todo says and, where it helps, text to copy. Copy text always keeps `[...]` slots for the person to fill. */
export function todoText(todo: Todo): { title: string; detail: string; copy?: string } {
	const p = todo.params;
	switch (todo.code) {
		case "metric":
			return {
				title: t`Add one true figure to ${str(p.entry)}`,
				detail: t`Pick one thing you did there that you can put a number on: how many, how often, how much time or money. If there is none, skip this step.`,
			};
		case "headlineRole":
			return {
				title: t`Say what you do in your headline`,
				detail: p.role
					? t`Name the kind of role you are aiming for, such as "${str(p.role)}", if it is true of you.`
					: t`Say what you do and what you are aiming for, in plain words.`,
			};
		case "aboutOpening":
			return {
				title: t`Rewrite the first two lines of your About`,
				detail: t`Only the first lines show before "see more". Start with what you do and what you want next.`,
			};
		case "aboutFigure":
			return {
				title: t`Put one true number in your About`,
				detail: t`A count, a size or a time. If you do not have one, leave it.`,
			};
		case "skillsAdd":
			return {
				title: t`Add skills you can back up`,
				detail: t`List at least five. Think of what you could talk about for two minutes.`,
			};
		case "skillsKeyword":
			return {
				title: t`Add "${str(p.term)}" to your skills`,
				detail: t`It is on your resume and in your saved postings, but not in your LinkedIn skills.`,
				copy: str(p.term),
			};
		case "featured":
			return {
				title: t`Add one item to Featured`,
				detail: t`A project, a post or a link to your work. Only things you are happy to have people open.`,
			};
		case "photo":
			return {
				title: t`Check your photo and banner`,
				detail: t`Is the photo clear, recent and just you? A banner is optional.`,
			};
		case "url":
			return {
				title: t`Choose a plain profile address`,
				detail: t`On LinkedIn: Edit public profile and URL. Aim for your name.`,
			};
		case "openToWork":
			return {
				title: t`Look at your Open to work setting`,
				detail: t`Decide who may see it. Only you can see and change it.`,
			};
		case "location":
			return { title: t`Check your location`, detail: t`Make sure it is the place you want people to find you in.` };
		case "jargon":
			return {
				title: t`Swap one filler word for a fact`,
				detail: t`Replace one phrase like "results-driven" with something you did.`,
			};
		case "recommendation":
			return {
				title: t`Ask one person for a short recommendation`,
				detail: t`Pick someone who has seen your work. Send it yourself from LinkedIn; ${appName} sends nothing.`,
				copy: t`Hi [Name], I'm updating my LinkedIn profile. Would you be willing to write two or three lines about our work on [project or course]? I'm happy to write one for you in return. Thank you either way.`,
			};
		case "featuredRefresh":
			return {
				title: t`Refresh one Featured item`,
				detail: t`Swap in something newer, or make sure the old link still opens.`,
			};
		case "reread":
			return { title: t`Read your profile once, start to finish`, detail: t`Fix one thing that is out of date.` };
	}
}
