import { agentRouter } from "../features/agent/router";
import { aiProvidersRouter } from "../features/ai-providers/router";
import { aiRouter } from "../features/ai/router";
import { applicationProfileRouter } from "../features/application-profile/router";
import { applicationsRouter } from "../features/applications/router";
import { assistantAccessRouter } from "../features/assistant-access/router";
import { authRouter } from "../features/auth/router";
import { autopilotRouter } from "../features/autopilot/router";
import { billingRouter } from "../features/billing/router";
import { careerRouter } from "../features/career/router";
import { coverLettersRouter } from "../features/cover-letters/router";
import { customDomainRouter } from "../features/custom-domain/router";
import { documentsRouter } from "../features/documents/router";
import { employerRouter } from "../features/employers/router";
import { evidenceRouter } from "../features/evidence/router";
import { feedbackRouter } from "../features/feedback/router";
import { flagsRouter } from "../features/flags/router";
import { guideRouter } from "../features/guide/router";
import { linkedinRouter } from "../features/linkedin/router";
import { listingsRouter } from "../features/listings/router";
import { mailRouter } from "../features/mail/router";
import { operatorsRouter } from "../features/operators/router";
import { outreachRouter } from "../features/outreach/router";
import { portfolioRouter } from "../features/portfolio/router";
import { pushRouter } from "../features/push/router";
import { readinessRouter } from "../features/readiness/router";
import { resumeRouter } from "../features/resume/router";
import { sponsorsRouter } from "../features/sponsors/router";
import { statisticsRouter } from "../features/statistics/router";
import { statusSignalRouter } from "../features/status-signals/router";
import { storageRouter } from "../features/storage/router";
import { teamsRouter } from "../features/teams/router";
import { webAccessRouter } from "../features/web-access/router";

export default {
	applicationProfile: applicationProfileRouter,
	ai: aiRouter,
	aiProviders: aiProvidersRouter,
	agent: agentRouter,
	applications: applicationsRouter,
	assistantAccess: assistantAccessRouter,
	autopilot: autopilotRouter,
	auth: authRouter,
	billing: billingRouter,
	career: careerRouter,
	coverLetters: coverLettersRouter,
	customDomain: customDomainRouter,
	discover: listingsRouter,
	documents: documentsRouter,
	employers: employerRouter,
	evidence: evidenceRouter,
	feedback: feedbackRouter,
	flags: flagsRouter,
	guide: guideRouter,
	linkedin: linkedinRouter,
	mail: mailRouter,
	push: pushRouter,
	outreach: outreachRouter,
	portfolio: portfolioRouter,
	readiness: readinessRouter,
	resume: resumeRouter,
	sponsors: sponsorsRouter,
	operators: operatorsRouter,
	statistics: statisticsRouter,
	applicationUpdates: statusSignalRouter,
	storage: storageRouter,
	teams: teamsRouter,
	webAccess: webAccessRouter,
};
