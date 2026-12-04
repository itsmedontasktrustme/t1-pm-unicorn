import React from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import WelcomePage from "./WelcomePage";
import { CurrentHouseholdProvider } from "../../logic/CurrentHousehold";
import { listMyHouseholds, listPendingInvitations } from "../../api/households";

jest.mock("@clerk/react", () => ({
  useUser: () => ({ isLoaded: false, isSignedIn: false, user: null }),
  useClerk: () => ({})
}));

jest.mock("../../api/households", () => {
  const actual = jest.requireActual("../../api/households");
  return { ...actual, listMyHouseholds: jest.fn(), listPendingInvitations: jest.fn() };
});

// CRA resets mock implementations before every test.
beforeEach(() => {
  listPendingInvitations.mockResolvedValue([]);
});

async function settle(rounds = 4) {
  for (let i = 0; i < rounds; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
  }
}

async function renderWelcome() {
  render(
    <MemoryRouter initialEntries={["/welcome"]}>
      <CurrentHouseholdProvider>
        <Routes>
          <Route path="/welcome" element={<WelcomePage />} />
          <Route path="/sign-in" element={<p>Sign-in page</p>} />
        </Routes>
      </CurrentHouseholdProvider>
    </MemoryRouter>
  );
  await settle();
}

test("HK-270: a resident with a household gets “Go to my household”", async () => {
  listMyHouseholds.mockResolvedValue([{ id: "1", name: "The Burrow" }]);
  await renderWelcome();

  expect(screen.getByRole("link", { name: /Go to my household/ })).toBeInTheDocument();
  expect(screen.getByText("Pick up where you left off, or start something new.")).toBeInTheDocument();
});

test("HK-270: a resident without a household does not get “Go to my household”, even with an older account", async () => {
  listMyHouseholds.mockResolvedValue([]);
  await renderWelcome();

  expect(screen.queryByRole("link", { name: /Go to my household/ })).not.toBeInTheDocument();
  expect(screen.getByText("You’re not in a household yet. What would you like to do?")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Create a household/ })).toBeInTheDocument();
});

test("HK-271: the resident can sign out from the Welcome screen", async () => {
  listMyHouseholds.mockResolvedValue([]);
  await renderWelcome();

  userEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await settle(1);

  expect(screen.getByText("Sign-in page")).toBeInTheDocument();
});
