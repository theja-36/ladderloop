import type { ReviewState, TeamRole } from "@reactive-resume/schema/teams";
import { useLingui } from "@lingui/react/macro";

/** The words for a team's roles, review states and recorded actions, in the reader's language. */
export function useTeamLabels() {
	const { t } = useLingui();
	const roles: Record<TeamRole, string> = {
		owner: t`Owner`,
		admin: t`Admin`,
		reviewer: t`Reviewer`,
		member: t`Member`,
	};
	const states: Record<ReviewState, string> = {
		requested: t`Waiting for a reviewer`,
		assigned: t`Being reviewed`,
		submitted: t`Waiting for approval`,
		delivered: t`Delivered`,
		closed: t`Closed`,
		withdrawn: t`Withdrawn`,
	};
	const actions: Record<string, string> = {
		created: t`Created the team`,
		"settings-changed": t`Changed the settings`,
		invited: t`Made an invitation`,
		"invite-revoked": t`Cancelled an invitation`,
		joined: t`Joined`,
		left: t`Left`,
		removed: t`Removed a member`,
		"role-changed": t`Changed a role`,
		"resource-added": t`Added a resource`,
		"resource-removed": t`Removed a resource`,
		shared: t`Put an application on the board`,
		unshared: t`Took an application off the board`,
		"review-requested": t`Asked for a review`,
		"review-assigned": t`Assigned a reviewer`,
		"review-commented": t`Commented on a review`,
		"review-submitted": t`Sent a review`,
		"review-approved": t`Approved a review`,
		"review-returned": t`Returned a review`,
		"review-closed": t`Closed a review`,
		"review-withdrawn": t`Withdrew a review`,
	};
	const kinds = { resume: t`Resume`, letter: t`Cover letter` };
	return { roles, states, actions, kinds };
}
