import { readFillSheet, sheetFillPlan } from "@reactive-resume/schema/applications/autofill";

const STATUS = {
	ready: "Will be filled",
	filled: "Filled",
	skipped: "Already has text, left as it is",
	manual: "Type this yourself",
	refused: "Answer this yourself",
	error: "Didn't take. Type it yourself",
};

const PROBLEMS = {
	unreadable: "That isn't a fill sheet. Copy it again from the application in lol.",
	expired: "That sheet is more than a day old. Review the packet again in lol.",
};

// Runs in the page's own world: it only marks the controls the page's framework holds. No value is passed in.
function markControlled() {
	for (const control of document.querySelectorAll("input, textarea"))
		if (Object.keys(control).some((key) => key.startsWith("__reactProps") || key.startsWith("__reactFiber")))
			control.setAttribute("data-lol-controlled", "");
}

async function runPlan(plan) {
	try {
		return await globalThis.RRFormFill(plan);
	} catch (error) {
		return { error: String(error?.message ?? error) };
	}
}

/** The reviewed fill: paste a sheet, see each field's outcome, then fill on a second press. Never submits. */
export function initFilling(document, chrome) {
	const $ = (id) => document.getElementById(id);
	const say = (text) => {
		$("fill-status").textContent = text;
	};
	let checked = null;
	const reset = () => {
		checked = null;
		$("apply").hidden = true;
		$("plan").replaceChildren();
		say("");
	};

	const run = async ({ tabId, sheet }, dryRun, notify) => {
		const target = { tabId };
		await chrome.scripting.executeScript({ target, world: "MAIN", func: markControlled });
		await chrome.scripting.executeScript({ target, world: "ISOLATED", files: ["form-fill.js"] });
		const [injected] = await chrome.scripting.executeScript({
			target,
			world: "ISOLATED",
			func: runPlan,
			args: [sheetFillPlan(sheet, { dryRun, notify })],
		});
		if (!injected?.result || injected.result.error) throw new Error(injected?.result?.error ?? "No result");
		return injected.result;
	};

	const show = (sheet, report) => {
		const rows = report.results
			.filter((row) => row.index !== undefined)
			.map((row) => {
				const field = sheet.fields[row.index];
				const item = document.createElement("li");
				const name = document.createElement("strong");
				name.textContent = field.label;
				const value = document.createElement("small");
				value.textContent = field.value.length > 240 ? `${field.value.slice(0, 240)}…` : field.value;
				const outcome = document.createElement("small");
				outcome.textContent = `${STATUS[row.status] ?? row.status}. ${row.detail}`;
				item.append(name, value, outcome);
				return item;
			});
		$("plan").replaceChildren(...rows);
		return report.results.filter((row) => row.index === undefined).length;
	};

	const reviewedTab = async (sheet) => {
		const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
		if (tab?.id && tab.url === sheet.targetUrl) return tab.id;
		say(`This tab isn't the form you reviewed. Open exactly this address, then check again:\n${sheet.targetUrl}`);
		return null;
	};

	$("sheet").addEventListener("input", reset);
	$("notify").addEventListener("change", reset);

	$("check").addEventListener("click", async () => {
		reset();
		const read = readFillSheet($("sheet").value);
		if (read.problem) {
			say(PROBLEMS[read.problem]);
			return;
		}
		$("check").disabled = true;
		try {
			const tabId = await reviewedTab(read.sheet);
			if (tabId === null) return;
			const notify = $("notify").checked;
			const report = await run({ tabId, sheet: read.sheet }, true, notify);
			const others = show(read.sheet, report);
			const ready = report.results.filter((row) => row.status === "ready").length;
			checked = ready > 0 ? { tabId, sheet: read.sheet, notify } : null;
			$("apply").hidden = !checked;
			say(
				`${read.sheet.role} at ${read.sheet.employer}. Fields to fill: ${ready}. Other fields on this page left for you: ${others}. Nothing has been written yet.`,
			);
		} catch {
			say("Couldn't read this page. Fill it in yourself.");
		} finally {
			$("check").disabled = false;
		}
	});

	$("apply").addEventListener("click", async () => {
		if (!checked) return;
		const current = checked;
		checked = null;
		$("apply").hidden = true;
		try {
			if ((await reviewedTab(current.sheet)) !== current.tabId) return;
			const report = await run(current, false, current.notify);
			show(current.sheet, report);
			const filled = report.results.filter((row) => row.status === "filled").length;
			// The sheet holds personal details; it isn't kept once used.
			$("sheet").value = "";
			say(
				report.submitBlocked
					? "The page tried to submit while it was being filled. lol stopped that. Check the page before you do anything else."
					: `Fields filled: ${filled}. Nothing was submitted. Check each one, attach your files, then submit yourself.`,
			);
		} catch {
			say("The page changed or refused the text. Check it, and fill the rest yourself.");
		}
	});
}
