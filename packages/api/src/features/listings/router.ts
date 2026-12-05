import z from "zod";
import {
	coverageSchema,
	dismissReasonSchema,
	employerPreferenceKindSchema,
	employerPreferenceSchema,
	listingSearchInputSchema,
	listingSearchResultSchema,
	listingUserStateSchema,
	listingViewSchema,
	listingQuerySchema,
	registerCheckSchema,
	savedSearchInputSchema,
	savedSearchNotifySchema,
	savedSearchSchema,
} from "@reactive-resume/schema/listings";
import {
	addBoardInputSchema,
	approveSourceInputSchema,
	readNowResultSchema,
	sourceRunsInputSchema,
	sourceRunsSchema,
	updateBoardInputSchema,
	updateTermsInputSchema,
	sourceAdminViewSchema,
} from "@reactive-resume/schema/source-admin";
import { protectedProcedure } from "../../context";
import { aiRequestRateLimit, resumeMutationRateLimit } from "../../middleware/rate-limit";
import { boardSubject, recordOperatorAction } from "../operators/audit";
import {
	addBoard,
	approveSource,
	readBoardNow,
	removeBoard,
	retireBoard,
	revokeSource,
	sourceAdminView,
	sourceRuns,
	updateBoard,
	updateTerms,
} from "./approvals";
import { getEmailPreference, setEmailPreference } from "./digest-email";
import { isOperator, operatorProcedure } from "./operator";
import { listingService } from "./service";
import { understandSearch } from "./understand";
import { MAX_UNDERSTAND_CHARS } from "./understand-rules";

const emailPreferenceSchema = z.strictObject({
	enabled: z.boolean(),
	mode: z.enum(["off", "outbox", "smtp"]),
	emailVerified: z.boolean(),
	disabledReason: z.string().nullable(),
});

const idInput = z.object({ id: z.string().min(1).max(64) });

export const listingsRouter = {
	understand: protectedProcedure
		.route({
			method: "POST",
			path: "/discover/understand",
			tags: ["Discover"],
			operationId: "understandSearchSentence",
			summary: "Turn a sentence into search filters",
			description:
				"Returns filters read from a sentence, for the person to check and apply. It searches and saves nothing. Rules answer unless the operator runs a local model; the sentence is never sent to a paid provider.",
		})
		.input(z.strictObject({ text: z.string().trim().min(1).max(MAX_UNDERSTAND_CHARS) }))
		.use(aiRequestRateLimit)
		.output(
			z.object({
				engine: z.enum(["rules", "local-model"]),
				localState: z.enum(["ready", "not-configured", "unreachable", "model-missing", "failed"]),
				query: listingQuerySchema,
			}),
		)
		.handler(({ input, context, signal }) => understandSearch(context.user.id, input.text, signal)),

	search: protectedProcedure
		.route({
			method: "POST",
			path: "/discover/search",
			tags: ["Discover"],
			operationId: "searchListings",
			summary: "Search listings",
			description:
				"Searches shared, source-attributed listings and shows, for each, which of your criteria it meets, which it misses and which the listing does not say. There is no match score. Sample listings are returned only when the operator enabled them and are always marked.",
		})
		.input(listingSearchInputSchema)
		.output(listingSearchResultSchema)
		.handler(({ input, context }) => listingService.search(context.user.id, input)),

	get: protectedProcedure
		.route({
			method: "GET",
			path: "/discover/listings/{id}",
			tags: ["Discover"],
			operationId: "getListing",
			summary: "Get a listing",
		})
		.input(idInput)
		.output(listingViewSchema)
		.handler(({ input, context }) => listingService.get(context.user.id, input.id)),

	registerCheck: protectedProcedure
		.route({
			method: "GET",
			path: "/discover/register-check/{applicationId}",
			tags: ["Discover"],
			operationId: "checkSponsorRegisters",
			summary: "Look up an application's employer on the imported sponsor registers",
			description:
				"Compares the employer's name with the registers imported for the application's country. A listed employer is not a promise to sponsor a role, and an absent one is not a refusal.",
		})
		.input(z.strictObject({ applicationId: z.string().min(1).max(64) }))
		.output(registerCheckSchema)
		.handler(({ input, context }) => listingService.registerCheck(context.user.id, input.applicationId)),

	setState: protectedProcedure
		.route({
			method: "PUT",
			path: "/discover/listings/{id}/state",
			tags: ["Discover"],
			operationId: "setListingState",
			summary: "Save, dismiss or mark a listing as applied",
			description:
				"Your own note on a listing. Marking it applied records what you tell us; it does not submit anything.",
		})
		.use(resumeMutationRateLimit)
		.input(idInput.extend({ state: listingUserStateSchema.nullable(), reason: dismissReasonSchema.optional() }))
		.output(z.object({ state: listingUserStateSchema.nullable() }))
		.handler(({ input, context }) =>
			listingService.setState(context.user.id, input.id, input.state, input.reason ?? null),
		),

	setEmployerPreference: protectedProcedure
		.route({
			method: "PUT",
			path: "/discover/listings/{id}/employer",
			tags: ["Discover"],
			operationId: "setEmployerPreference",
			summary: "Follow or hide the employer of a listing",
			description:
				"Following surfaces that employer's new roles first in your lists; hiding keeps them out of your lists. The employer is taken from the listing. Private to you.",
		})
		.use(resumeMutationRateLimit)
		.input(idInput.extend({ kind: employerPreferenceKindSchema.nullable() }))
		.output(z.object({ kind: employerPreferenceKindSchema.nullable() }))
		.handler(({ input, context }) => listingService.setEmployerPreference(context.user.id, input.id, input.kind)),

	employerPreferences: {
		list: protectedProcedure
			.route({
				method: "GET",
				path: "/discover/employers",
				tags: ["Discover"],
				operationId: "listEmployerPreferences",
				summary: "Employers you follow or hide",
			})
			.input(z.object({}))
			.output(z.array(employerPreferenceSchema))
			.handler(({ context }) => listingService.listEmployerPreferences(context.user.id)),

		clear: protectedProcedure
			.route({
				method: "DELETE",
				path: "/discover/employers/{employerNorm}",
				tags: ["Discover"],
				operationId: "clearEmployerPreference",
				summary: "Stop following or hiding an employer",
			})
			.use(resumeMutationRateLimit)
			.input(z.object({ employerNorm: z.string().min(1).max(200) }))
			.output(z.object({ ok: z.boolean() }))
			.handler(({ input, context }) => listingService.clearEmployerPreference(context.user.id, input.employerNorm)),
	},

	prepareApplication: protectedProcedure
		.route({
			method: "POST",
			path: "/discover/listings/{id}/prepare",
			tags: ["Discover"],
			operationId: "prepareApplicationFromListing",
			summary: "Start an application from a listing",
			description:
				"Creates a tracked application at the Saved stage with the listing's details and source, or returns the one already linked. Nothing is submitted.",
		})
		.use(resumeMutationRateLimit)
		.input(idInput)
		.output(z.object({ applicationId: z.string(), created: z.boolean() }))
		.handler(({ input, context }) => listingService.prepareApplication(context.user.id, input.id)),

	markVisit: protectedProcedure
		.route({
			method: "POST",
			path: "/discover/visit",
			tags: ["Discover"],
			operationId: "markDiscoverVisit",
			summary: "Record a visit to Discover",
			description: "Sets the point 'new since your last visit' is measured from.",
		})
		.input(z.object({}))
		.output(z.object({ ok: z.boolean() }))
		.handler(({ context }) => listingService.markVisit(context.user.id)),

	coverage: protectedProcedure
		.route({
			method: "GET",
			path: "/discover/coverage",
			tags: ["Discover"],
			operationId: "getDiscoverCoverage",
			summary: "What the listings store covers",
			description:
				"Per-source health and live listing counts by country, plus what is switched off and why. Sample listings are counted separately.",
		})
		.input(z.object({}))
		.output(coverageSchema)
		.handler(async ({ context }) => listingService.coverage(await isOperator(context))),

	emailPreference: {
		get: protectedProcedure
			.route({
				method: "GET",
				path: "/discover/email-preference",
				tags: ["Discover"],
				operationId: "getDigestEmailPreference",
				summary: "Whether saved-search digests are also emailed to you",
			})
			.input(z.object({}))
			.output(emailPreferenceSchema)
			.handler(({ context }) => getEmailPreference(context.user.id)),
		set: protectedProcedure
			.route({
				method: "PUT",
				path: "/discover/email-preference",
				tags: ["Discover"],
				operationId: "setDigestEmailPreference",
				summary: "Turn saved-search digest email on or off",
				description:
					"Off by default. Turning it on needs a verified email address. The unsubscribe link in every email turns it off again.",
			})
			.use(resumeMutationRateLimit)
			.input(z.object({ enabled: z.boolean() }))
			.output(emailPreferenceSchema)
			.handler(({ input, context }) => setEmailPreference(context.user.id, input.enabled)),
	},

	sources: {
		admin: operatorProcedure
			.route({
				method: "GET",
				path: "/discover/sources/admin",
				tags: ["Discover"],
				operationId: "getSourceAdmin",
				summary: "Every job source with its terms, approval, settings and boards (operators only)",
				description:
					"The registry's terms and restrictions for each source, the recorded approval if any, whether the settings it needs are set (never their values), its boards and the approval history.",
			})
			.input(z.object({}))
			.output(sourceAdminViewSchema)
			.handler(() => sourceAdminView()),
		approve: operatorProcedure
			.route({
				method: "POST",
				path: "/discover/sources/approvals",
				tags: ["Discover"],
				operationId: "approveSource",
				summary: "Record an approval for a job source (operators only)",
				description:
					"Records that an operator read the source's terms and approves use within the given scope. A licensed source needs the licence reference. Prohibited sources and the link reader can never be approved. Reading still needs the operator switch.",
			})
			.use(resumeMutationRateLimit)
			.input(approveSourceInputSchema)
			.output(z.object({ ok: z.literal(true) }))
			.handler(({ input, context }) => approveSource(context.user.id, input)),
		updateTerms: operatorProcedure
			.route({
				method: "PUT",
				path: "/discover/sources/{registryId}/terms",
				tags: ["Discover"],
				operationId: "updateSourceTerms",
				summary: "Edit a job source's terms (operators only)",
				description:
					"Records a new version of a source's status (not reviewed, licence required or prohibited; never permitted), restrictions, evidence and credit line, with why. The newest version replaces the registry's text. A prohibited source stops reading at the next poll.",
			})
			.use(resumeMutationRateLimit)
			.input(updateTermsInputSchema)
			.output(z.object({ ok: z.literal(true) }))
			.handler(({ input, context }) => updateTerms(context.user.id, input)),
		revoke: operatorProcedure
			.route({
				method: "DELETE",
				path: "/discover/sources/approvals/{registryId}",
				tags: ["Discover"],
				operationId: "revokeSourceApproval",
				summary: "Revoke a job source's approval (operators only)",
				description:
					"Reads stop at the next poll. Listings already stored stay as they are. The history keeps the row.",
			})
			.use(resumeMutationRateLimit)
			.input(z.object({ registryId: z.string().min(1).max(64) }))
			.output(z.object({ ok: z.literal(true) }))
			.handler(({ input, context }) => revokeSource(context.user.id, input.registryId)),
		addBoard: operatorProcedure
			.route({
				method: "POST",
				path: "/discover/sources/boards",
				tags: ["Discover"],
				operationId: "addSourceBoard",
				summary: "Add a board (an employer or a search) to a reader (operators only)",
				description:
					"Boards are shared by everyone. The reader's own rules decide which board names it accepts. Adding one fetches nothing until its source is approved and reading is on.",
			})
			.use(resumeMutationRateLimit)
			.input(addBoardInputSchema)
			.output(z.object({ id: z.string() }))
			.handler(async ({ input, context }) => {
				const result = await addBoard(input);
				await recordOperatorAction(context.user.id, "board.add", await boardSubject(result.id));
				return result;
			}),
		runs: operatorProcedure
			.route({
				method: "GET",
				path: "/discover/sources/runs",
				tags: ["Discover"],
				operationId: "listSourceRuns",
				summary: "Recent reads of job-source boards (operators only)",
				description:
					"The recorded reads, newest first, for one board or all, optionally of one outcome, with counts for the last 24 hours. The last 50 reads per board are kept. Reasons are short codes, never vendor text.",
			})
			.input(sourceRunsInputSchema)
			.output(sourceRunsSchema)
			.handler(({ input }) => sourceRuns(input)),
		updateBoard: operatorProcedure
			.route({
				method: "PATCH",
				path: "/discover/sources/boards/{id}",
				tags: ["Discover"],
				operationId: "updateSourceBoard",
				summary: "Rename a board or change how often it is read (operators only)",
				description: "The interval is between 15 minutes and 7 days; the next read moves with it.",
			})
			.use(resumeMutationRateLimit)
			.input(updateBoardInputSchema)
			.output(z.object({ id: z.string() }))
			.handler(async ({ input, context }) => {
				const result = await updateBoard(input.id, input);
				await recordOperatorAction(
					context.user.id,
					"board.update",
					await boardSubject(input.id),
					input.intervalMinutes,
				);
				return result;
			}),
		retireBoard: operatorProcedure
			.route({
				method: "POST",
				path: "/discover/sources/boards/{id}/retire",
				tags: ["Discover"],
				operationId: "retireSourceBoard",
				summary: "Stop a board and close its listings (operators only)",
				description:
					"Pauses the board and closes its open listings, so they leave search and alerts. People keep what they saved or applied to.",
			})
			.use(resumeMutationRateLimit)
			.input(idInput)
			.output(z.object({ id: z.string(), closed: z.number().int() }))
			.handler(async ({ input, context }) => {
				const result = await retireBoard(input.id);
				await recordOperatorAction(context.user.id, "board.retire", await boardSubject(input.id), result.closed);
				return result;
			}),
		removeBoard: operatorProcedure
			.route({
				method: "DELETE",
				path: "/discover/sources/boards/{id}",
				tags: ["Discover"],
				operationId: "removeSourceBoard",
				summary: "Remove a board with its listings and history (operators only)",
				description:
					"Refused while anyone has saved, hidden, applied to or queued one of its listings; stop and close the board instead.",
			})
			.use(resumeMutationRateLimit)
			.input(idInput)
			.output(z.object({ id: z.string() }))
			.handler(async ({ input, context }) => {
				// Named before it goes, so the record still says which board it was.
				const subject = await boardSubject(input.id);
				const result = await removeBoard(input.id);
				await recordOperatorAction(context.user.id, "board.remove", subject);
				return result;
			}),
		readNow: operatorProcedure
			.route({
				method: "POST",
				path: "/discover/sources/boards/{id}/read",
				tags: ["Discover"],
				operationId: "readSourceBoardNow",
				summary: "Read one board now (operators only)",
				description:
					"Reads one board straight away instead of waiting for its schedule. The approval, reader, operator switch, settings and host budget still apply; a pause, a block, a source's back-off and a read already in progress are respected.",
			})
			.use(resumeMutationRateLimit)
			.input(idInput)
			.output(readNowResultSchema)
			.handler(async ({ input, context }) => {
				const result = await readBoardNow(input.id);
				await recordOperatorAction(context.user.id, "board.read", await boardSubject(input.id), result.status);
				return result;
			}),
		setPaused: operatorProcedure
			.route({
				method: "PUT",
				path: "/discover/sources/{id}/paused",
				tags: ["Discover"],
				operationId: "setSourcePaused",
				summary: "Pause or resume reading a source (operators only)",
				description:
					"Stops or restarts scheduled reads of one live source. Sources are shared, so this is limited to accounts with the admin role. Resuming never overrides the registry permission or the operator switch.",
			})
			.use(resumeMutationRateLimit)
			.input(idInput.extend({ paused: z.boolean() }))
			.output(z.object({ id: z.string(), pausedAt: z.string().nullable() }))
			.handler(async ({ input, context }) => {
				const result = await listingService.setSourcePaused(input.id, input.paused);
				await recordOperatorAction(
					context.user.id,
					input.paused ? "board.pause" : "board.resume",
					await boardSubject(input.id),
				);
				return result;
			}),
	},

	savedSearches: {
		list: protectedProcedure
			.route({
				method: "GET",
				path: "/discover/saved-searches",
				tags: ["Discover"],
				operationId: "listSavedSearches",
				summary: "List saved searches",
			})
			.input(z.object({}))
			.output(z.array(savedSearchSchema))
			.handler(({ context }) => listingService.savedSearches(context.user.id)),
		create: protectedProcedure
			.route({
				method: "POST",
				path: "/discover/saved-searches",
				tags: ["Discover"],
				operationId: "createSavedSearch",
				summary: "Save a search",
			})
			.use(resumeMutationRateLimit)
			.input(savedSearchInputSchema)
			.output(z.object({ id: z.string() }))
			.handler(({ input, context }) => listingService.createSavedSearch(context.user.id, input)),
		update: protectedProcedure
			.route({
				method: "PATCH",
				path: "/discover/saved-searches/{id}",
				tags: ["Discover"],
				operationId: "updateSavedSearch",
				summary: "Rename, pause or change notifications for a saved search",
				description:
					"notify is off, instant (an alert after each source read, at most once per listing, never for closed listings or ones with strong scam signs), daily or weekly (a digest).",
			})
			.use(resumeMutationRateLimit)
			.input(
				idInput.extend({
					name: z.string().trim().min(1).max(80).optional(),
					notify: savedSearchNotifySchema.optional(),
					paused: z.boolean().optional(),
				}),
			)
			.output(z.object({ id: z.string() }))
			.handler(({ input, context }) => {
				const { id, ...patch } = input;
				return listingService.updateSavedSearch(context.user.id, id, patch);
			}),
		delete: protectedProcedure
			.route({
				method: "DELETE",
				path: "/discover/saved-searches/{id}",
				tags: ["Discover"],
				operationId: "deleteSavedSearch",
				summary: "Delete a saved search",
			})
			.use(resumeMutationRateLimit)
			.input(idInput)
			.output(z.object({ id: z.string() }))
			.handler(({ input, context }) => listingService.deleteSavedSearch(context.user.id, input.id)),
	},
};
