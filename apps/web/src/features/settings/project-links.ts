import type { IconName } from "@reactive-resume/ui/components/icon";
import { t } from "@lingui/core/macro";

/** The project's own pages, under Settings on desktop and as rows on the phone's Settings root. */
export const getProjectLinks = (): { href: string; label: string; icon: IconName }[] => [
	// Third-party software this product includes, with its licenses (THIRD_PARTY_NOTICES.md in the repository).
	{ href: "/third-party-notices.txt", label: t`Open-source notices`, icon: "code" },
];
