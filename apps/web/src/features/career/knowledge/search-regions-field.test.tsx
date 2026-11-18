import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vite-plus/test";
// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { useState } from "react";
import { SearchRegionsField } from "./search-regions-field";

beforeAll(() => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
});

afterEach(() => {
	vi.restoreAllMocks();
});

function deviceTimeZone(timeZone: string) {
	const resolvedOptions = Intl.DateTimeFormat.prototype.resolvedOptions;
	vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(function (this: Intl.DateTimeFormat) {
		return { ...resolvedOptions.call(this), timeZone };
	});
}

/** Holds the value like the Preferences draft does, so the field re-renders with what it saved. */
function Harness(props: { initial: string[] | null | undefined; onChange: (next: string[]) => void }) {
	const [value, setValue] = useState(props.initial);
	return (
		<I18nProvider i18n={i18n}>
			<SearchRegionsField
				value={value}
				onChange={(next) => {
					props.onChange(next);
					setValue(next);
				}}
			/>
		</I18nProvider>
	);
}

// D-009: target countries are what the user chose; neither the device nor the account time zone fills them in.
describe("SearchRegionsField", () => {
	it("shows nothing chosen yet, never a time zone's country, and saves nothing on mount", () => {
		deviceTimeZone("Australia/Melbourne");
		const onChange = vi.fn();
		render(<Harness initial={undefined} onChange={onChange} />);
		expect(screen.getByText("Not chosen yet")).toBeInTheDocument();
		expect(screen.queryByText("Australia")).not.toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Use my timezone" })).not.toBeInTheDocument();
		expect(onChange).not.toHaveBeenCalled();
	});

	it("labels the field as where the user wants to work, separate from where they live", () => {
		render(<Harness initial={null} onChange={vi.fn()} />);
		expect(screen.getByText("Countries you want to work in")).toBeInTheDocument();
		expect(screen.getByText(/separate from where you live/)).toBeInTheDocument();
	});

	it("adds a country found by searching", async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();
		render(<Harness initial={["DE"]} onChange={onChange} />);
		await user.click(screen.getByRole("combobox", { name: "Add a country" }));
		await user.type(await screen.findByPlaceholderText("Search countries"), "fra");
		await user.click(await screen.findByRole("option", { name: "France" }));
		expect(onChange).toHaveBeenLastCalledWith(["DE", "FR"]);
		expect(screen.getByRole("button", { name: "Remove France" })).toBeInTheDocument();
	});

	it("can't add a fourth country", async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();
		render(<Harness initial={["DE", "FR", "IT"]} onChange={onChange} />);
		await user.click(screen.getByRole("combobox", { name: "Add a country" }));
		await user.type(await screen.findByPlaceholderText("Search countries"), "spa");
		const spain = await screen.findByRole("option", { name: "Spain" });
		expect(spain).toHaveAttribute("aria-disabled", "true");
		await user.click(spain);
		expect(onChange).not.toHaveBeenCalled();
	});

	it("removing every chip saves anywhere", async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();
		render(<Harness initial={["IN"]} onChange={onChange} />);
		await user.click(screen.getByRole("button", { name: "Remove India" }));
		expect(onChange).toHaveBeenLastCalledWith([]);
		expect(screen.getByText("Anywhere")).toBeInTheDocument();
	});
});
