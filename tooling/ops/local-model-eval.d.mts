export type CaseResult = { name: string; passed: boolean; seconds: number; error?: string };
export const CASES: { name: string; prompt: string; pass: (reply: string) => boolean }[];
export function evaluate(options: {
	baseUrl: string;
	model: string;
	request?: typeof fetch;
	timeoutMs?: number;
}): Promise<{ model: string; passed: number; total: number; results: CaseResult[] }>;
