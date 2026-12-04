import React from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import PeoplePage from "./PeoplePage";
import { CurrentHouseholdProvider } from "../../logic/CurrentHousehold";
import { resetPlaceholderData } from "../../api/households";

jest.mock("@clerk/react", () => ({
  useUser: () => ({ isLoaded: false, isSignedIn: false, user: null })
}));

jest.mock("../../logic/HistoryTracker", () => ({ trackAction: () => {} }));

// Several async steps (household list → household → invitations); see HouseholdPage.test.js.
async function settle(rounds = 5) {
  for (let i = 0; i < rounds; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
  }
}

async function renderPeople(householdId) {
  window.localStorage.setItem("homekeeper.currentHouseholdId", householdId);
  render(
    <MemoryRouter>
      <CurrentHouseholdProvider>
        <PeoplePage />
      </CurrentHouseholdProvider>
    </MemoryRouter>
  );
  await settle();
}

beforeEach(() => {
  window.localStorage.clear();
  resetPlaceholderData();
});

test("BR-INV-01: a housemate cannot invite and sees who can", async () => {
  await renderPeople("hh-private-drive");

  expect(screen.getByText("Only the owner can invite residents to this household")).toBeInTheDocument();
  expect(screen.getByText(/Ask Vernon D\./)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Invite resident/i })).not.toBeInTheDocument();
});

test("BR-INV-03 / 04 / 10: the owner sees the household's code and creates a new 7-day code that replaces it", async () => {
  await renderPeople("hh-gryffindor");

  expect(screen.getByText("HK-Q3T8-1X")).toBeInTheDocument();
  expect(screen.queryByText(/Waiting for your answer/)).not.toBeInTheDocument();

  userEvent.click(screen.getByRole("button", { name: /New code/i }));
  expect(screen.queryByLabelText(/Valid for/i)).not.toBeInTheDocument();
  expect(screen.getByText(/valid for 7 days and can be used once/)).toBeInTheDocument();
  expect(screen.getByText("The household’s current code will stop working.")).toBeInTheDocument();

  userEvent.click(screen.getByRole("button", { name: /Create invitation/i }));
  await settle();

  expect(screen.getByRole("heading", { name: "Invitation ready" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Copy code" })).toBeInTheDocument();
  expect(screen.getByText(/Expires on/)).toBeInTheDocument();
  // The previous code stopped being valid.
  expect(screen.queryByText("HK-Q3T8-1X")).not.toBeInTheDocument();
});

test("US4 6a/6b: the owner's own role actions are disabled with the reasons", async () => {
  await renderPeople("hh-gryffindor");

  userEvent.click(screen.getByRole("button", { name: "Manage Harry Potter" }));

  expect(screen.getByRole("button", { name: /Remove manager role/i })).toBeDisabled();
  expect(screen.getByText("The owner must always be a manager")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Give up owner role/i })).toBeDisabled();
  expect(screen.getByText("Hand over the owner role to another housemate first")).toBeInTheDocument();
  // BR-HH-52: the owner cannot leave either.
  expect(screen.getByRole("button", { name: /Leave household/i })).toBeDisabled();
});

test("US4: the owner grants the manager role", async () => {
  await renderPeople("hh-gryffindor");

  userEvent.click(screen.getByRole("button", { name: "Manage Hermione G." }));
  userEvent.click(screen.getByRole("button", { name: /Grant manager role/i }));
  await settle();

  expect(screen.getByText("Hermione G. is now a manager")).toBeInTheDocument();
  expect(screen.getAllByText("Manager")).toHaveLength(3);
});

test("US4: after handing over ownership the previous owner stays a manager", async () => {
  await renderPeople("hh-gryffindor");

  userEvent.click(screen.getByRole("button", { name: "Manage Ron W." }));
  userEvent.click(screen.getByRole("button", { name: /Hand over owner role/i }));
  expect(screen.getByRole("heading", { name: "Hand over ownership?" })).toBeInTheDocument();
  userEvent.click(screen.getByRole("button", { name: "Hand over" }));
  await settle();

  expect(screen.getByText("Ron W. is now the owner")).toBeInTheDocument();
  // The former owner no longer manages invitations or roles.
  expect(screen.getByText("Only the owner can invite residents to this household")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Manage / })).not.toBeInTheDocument();
  // Harry and Ron are managers, Ron is the owner.
  expect(screen.getAllByText("Manager")).toHaveLength(2);
  expect(screen.getAllByText("Owner")).toHaveLength(1);
});

test("HK-278 BR-HH-50 / 54: the owner removes a housemate after seeing the consequences", async () => {
  await renderPeople("hh-gryffindor");

  userEvent.click(screen.getByRole("button", { name: "Manage Ron W." }));
  userEvent.click(screen.getByRole("button", { name: /Remove from household/i }));
  expect(screen.getByRole("heading", { name: "Remove Ron W.?" })).toBeInTheDocument();
  expect(screen.getByText(/Completed tasks and cookies stay/i)).toBeInTheDocument();
  userEvent.click(screen.getByRole("button", { name: "Remove" }));
  await settle();

  expect(screen.getByText("Ron W. was removed from Gryffindor Tower")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Manage Ron W." })).not.toBeInTheDocument();
});
