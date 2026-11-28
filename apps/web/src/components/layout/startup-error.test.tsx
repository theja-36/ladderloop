// @vitest-environment happy-dom

import { act, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { showStartupError } from "./startup-error";
import { SessionCheckError } from "@/libs/auth/session";

const loadLocaleMock = vi.hoisted(() => vi.fn());

vi.mock("@/libs/locale", () => ({ getLocale: () => "en-US", loadLocale: loadLocaleMock }));
vi.mock("@/libs/auth/client", () => ({ authClient: {} }));

const mountPoint = () => {
	const element = document.createElement("div");
	document.body.append(element);
	return element;
};

beforeEach(() => {
	i18n.load("en", {});
	i18n.activate("en");
	loadLocaleMock.mockReset().mockResolvedValue(undefined);
	vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => document.body.replaceChildren());

it("says to wait when the sign-in check was refused by the rate limit", async () => {
	const element = mountPoint();
	await act(() => showStartupError(element, new SessionCheckError("secret-detail", 429)));

	expect(screen.getByRole("heading", { name: "Too many requests" })).toBeTruthy();
	expect(screen.getByText("Wait a minute, then try again.")).toBeTruthy();
	expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
	expect(document.body.textContent).not.toContain("secret-detail");
});

it("offers a reload for any other failure", async () => {
	const element = mountPoint();
	await act(() => showStartupError(element, new SessionCheckError("secret-detail", 500)));

	expect(screen.getByRole("heading", { name: "This page didn't load" })).toBeTruthy();
	expect(screen.getByRole("button", { name: "Reload" })).toBeTruthy();
	expect(document.body.textContent).not.toContain("secret-detail");
});

it("still says something readable when no translation catalog can be loaded", async () => {
	loadLocaleMock.mockRejectedValue(new Error("offline"));
	const element = mountPoint();
	await act(() => showStartupError(element, new Error("offline")));

	expect(element.textContent).toContain("This page didn't load. Reload to try again.");
	expect(screen.getByRole("button", { name: "Reload" })).toBeTruthy();
});

it("leaves a prerendered page in place", async () => {
	const element = mountPoint();
	element.innerHTML = "<h1>Homepage</h1>";
	await act(() => showStartupError(element, new SessionCheckError("limited", 429)));

	expect(element.innerHTML).toBe("<h1>Homepage</h1>");
});
