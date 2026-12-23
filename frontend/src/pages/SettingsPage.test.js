import React from "react";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import SettingsPage from "./SettingsPage";
import { CurrentHouseholdProvider } from "../logic/CurrentHousehold";
import { changeRole, getHousehold, renameHousehold, resetPlaceholderData } from "../api/households";

jest.mock("@clerk/react", () => ({
  useUser: () => ({ isLoaded: false, isSignedIn: false, user: null }),
  useClerk: () => ({})
}));

jest.mock("../logic/HistoryTracker", () => ({ trackAction: () => {} }));

async function settle(rounds = 5) {
  for (let i = 0; i < rounds; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
  }
}

async function renderSettings(householdId) {
  window.localStorage.setItem("homekeeper.currentHouseholdId", householdId);
  render(
    <MemoryRouter initialEntries={["/settings"]}>
      <CurrentHouseholdProvider>
        <Routes>
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/welcome" element={<p>Welcome screen</p>} />
          <Route path="/sign-in" element={<p>Sign-in screen</p>} />
        </Routes>
      </CurrentHouseholdProvider>
    </MemoryRouter>
  );
  await settle();
}

beforeEach(() => {
  window.localStorage.clear();
  resetPlaceholderData();
});

test("a manager cannot rename the household after handing over ownership", async () => {
  const user = { id: "dev-demo-resident" };
  await changeRole(user, "hh-gryffindor", "demo-ron", "hand-over-owner");
  await renderSettings("hh-gryffindor");
  expect(screen.getByText("Gryffindor Tower")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Rename household" })).not.toBeInTheDocument();
  await expect(renameHousehold(user, "hh-gryffindor", "Other")).rejects.toMatchObject({ code: "not-owner" });
});

test("the owner can rename the shared household", async () => {
  await renderSettings("hh-gryffindor");
  userEvent.click(screen.getByRole("button", { name: "Rename household" }));
  const field = screen.getByLabelText("Household name");
  expect(field).toHaveValue("Gryffindor Tower");
  userEvent.clear(field);
  userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(screen.getByText(/Please enter a household name/)).toBeInTheDocument();
  userEvent.type(field, "New home");
  userEvent.click(screen.getByRole("button", { name: "Save" }));
  await settle();
  expect(screen.getByText("New home")).toBeInTheDocument();
  expect((await getHousehold({ id: "demo-ron" }, "hh-gryffindor")).name).toBe("New home");
});

test("HK-278 BR-HH-51 / 54: a housemate leaves the household", async () => {
  await renderSettings("hh-private-drive");
  expect(screen.queryByRole("button", { name: "Rename household" })).not.toBeInTheDocument();

  userEvent.click(screen.getByRole("button", { name: "Leave household" }));
  expect(screen.getByRole("heading", { name: "Leave Private Drive No. 4?" })).toBeInTheDocument();
  userEvent.click(screen.getAllByRole("button", { name: "Leave household" }).pop());
  await settle();

  expect(screen.getByText("You left Private Drive No. 4")).toBeInTheDocument();
});

test("HK-278 BR-HH-52: the owner cannot leave and is told why", async () => {
  await renderSettings("hh-gryffindor");

  expect(screen.getByRole("button", { name: "Leave household" })).toBeDisabled();
  expect(screen.getByText(/The owner cannot leave the household/)).toBeInTheDocument();
});

test("HK-278 BR-HH-60 / 61: the owner deletes the household after typing its name", async () => {
  await renderSettings("hh-gryffindor");

  userEvent.click(screen.getByRole("button", { name: "Delete household" }));
  const field = screen.getByLabelText("Type the household name to confirm");
  userEvent.type(field, "Gryffindor");
  userEvent.click(screen.getAllByRole("button", { name: "Delete household" }).pop());
  await settle();
  expect(screen.getByText("The household name does not match")).toBeInTheDocument();

  userEvent.type(field, " Tower");
  userEvent.click(screen.getAllByRole("button", { name: "Delete household" }).pop());
  await settle();
  expect(screen.getByText("Gryffindor Tower was deleted")).toBeInTheDocument();
});

test("HK-278 BR-RES-09: the owner of a household with housemates cannot delete the account yet", async () => {
  await renderSettings("hh-gryffindor");

  userEvent.click(screen.getByRole("button", { name: "Delete account" }));
  await settle();

  expect(screen.getByText("Hand over the owner role in your households first")).toBeInTheDocument();
  expect(within(screen.getByRole("alertdialog")).getByText("Gryffindor Tower")).toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: "Delete account" })).toHaveLength(1);
});
