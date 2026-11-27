import type { Application } from "./types";
import type {
	EmploymentType,
	OpportunityKind,
	SalaryDetail,
	SalaryPeriod,
	WorkArrangement,
} from "@reactive-resume/schema/applications/opportunity";
import { deadlineSchema, salaryDetailSchema } from "@reactive-resume/schema/applications/opportunity";

/** The opportunity fields of the Save a job dialog and the edit form: text as typed, nothing assumed. */
export type OpportunityForm = {
	kind: OpportunityKind;
	country: string;
	arrangement: "" | WorkArrangement;
	employmentType: "" | EmploymentType;
	deadline: string;
	payMin: string;
	payMax: string;
	payCurrency: string;
	payPeriod: "" | SalaryPeriod;
};

export const emptyOpportunityForm = (): OpportunityForm => ({
	kind: "job",
	country: "",
	arrangement: "",
	employmentType: "",
	deadline: "",
	payMin: "",
	payMax: "",
	payCurrency: "",
	payPeriod: "",
});

type OpportunitySource = Pick<
	Application,
	"opportunityKind" | "targetCountry" | "workArrangement" | "employmentType" | "deadline" | "salaryDetail"
>;

export function opportunityFormFrom(application: OpportunitySource): OpportunityForm {
	const pay = application.salaryDetail;
	return {
		kind: application.opportunityKind,
		country: application.targetCountry ?? "",
		arrangement: application.workArrangement ?? "",
		employmentType: application.employmentType ?? "",
		deadline: application.deadline ?? "",
		payMin: pay?.min != null ? String(pay.min) : "",
		payMax: pay?.max != null ? String(pay.max) : "",
		payCurrency: pay?.currency ?? "",
		payPeriod: pay?.period ?? "",
	};
}

/** "50000", "50,000" and "1 250.5" are amounts; "5o,0", "1,5" and "-3" are not guessed at. */
export function parseAmount(value: string): number | null | "invalid" {
	const text = value.trim().replace(/\s+/g, "");
	if (!text) return null;
	const plain = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(text) ? text.replaceAll(",", "") : text;
	if (!/^\d+(\.\d+)?$/.test(plain)) return "invalid";
	const amount = Number(plain);
	return Number.isFinite(amount) ? amount : "invalid";
}

export type OpportunityIssue = "min" | "max" | "currency" | "period" | "range" | "deadline";

export type OpportunityPayload = {
	opportunityKind: OpportunityKind;
	targetCountry: string | null;
	workArrangement: WorkArrangement | null;
	employmentType: EmploymentType | null;
	deadline: string | null;
	salaryDetail: SalaryDetail | null;
};

/** The values to save, or what to fix. Blank fields become null (unknown), never a default. */
export function opportunityPayload(
	form: OpportunityForm,
): { ok: true; value: OpportunityPayload } | { ok: false; issues: OpportunityIssue[] } {
	const issues: OpportunityIssue[] = [];
	const min = parseAmount(form.payMin);
	const max = parseAmount(form.payMax);
	if (min === "invalid") issues.push("min");
	if (max === "invalid") issues.push("max");
	const hasAmount = (min !== null && min !== "invalid") || (max !== null && max !== "invalid");
	const hasOther = Boolean(form.payCurrency || form.payPeriod);
	if (hasAmount && !form.payCurrency) issues.push("currency");
	if (hasAmount && !form.payPeriod) issues.push("period");
	if (!hasAmount && hasOther && min !== "invalid" && max !== "invalid") issues.push("min");
	if (typeof min === "number" && typeof max === "number" && min > max) issues.push("range");
	if (form.deadline && !deadlineSchema.safeParse(form.deadline).success) issues.push("deadline");
	if (issues.length) return { ok: false, issues: [...new Set(issues)] };

	let salaryDetail: SalaryDetail | null = null;
	if (hasAmount) {
		const parsed = salaryDetailSchema.safeParse({
			min: typeof min === "number" ? min : null,
			max: typeof max === "number" ? max : null,
			currency: form.payCurrency || null,
			period: form.payPeriod || null,
		});
		if (!parsed.success) return { ok: false, issues: ["currency"] };
		salaryDetail = parsed.data;
	}
	return {
		ok: true,
		value: {
			opportunityKind: form.kind,
			targetCountry: form.country || null,
			workArrangement: form.arrangement || null,
			employmentType: form.employmentType || null,
			deadline: form.deadline || null,
			salaryDetail,
		},
	};
}

/** Pay as a short sentence in the currency and period it was stated in. No conversion, no rounding to another unit. */
export function formatPay(pay: SalaryDetail | null | undefined, locale: string): string | null {
	if (!pay || !pay.currency || !pay.period || (pay.min === null && pay.max === null)) return null;
	const currency = pay.currency;
	const money = (amount: number) => {
		try {
			return new Intl.NumberFormat(locale, {
				style: "currency",
				currency,
				maximumFractionDigits: amount % 1 ? 2 : 0,
			}).format(amount);
		} catch {
			return `${amount} ${currency}`;
		}
	};
	const low = pay.min ?? pay.max;
	const high = pay.max ?? pay.min;
	if (low === null || high === null) return null;
	const range = low === high ? money(low) : `${money(low)}–${money(high)}`;
	return `${range} / ${pay.period}`;
}
