import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import HouseholdStartPage from "./HouseholdStartPage";
import { CurrentHouseholdProvider } from "../../logic/CurrentHousehold";
import { getInvitation, resetPlaceholderData } from "../../api/households";

jest.mock("@clerk/react", () => ({
  useUser: () => ({ isLoaded: false, isSignedIn: false, user: null })
}));

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <CurrentHouseholdProvider>
        <Routes>
          <Route path="/household/new" element={<HouseholdStartPage mode="create" />} />
          <Route path="/household/join" element={<HouseholdStartPage mode="join" />} />
          <Route path="/home" element={<p>Household home</p>} />
        </Routes>
      </CurrentHouseholdProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  resetPlaceholderData();
});

test("US1 5a: creating without a name shows the error from the user story", async () => {
  renderAt("/household/new");

  userEvent.click(screen.getByRole("button", { name: /Create household/i }));

  expect(await screen.findByText("Please enter a household name (max 20 characters)")).toBeInTheDocument();
  expect(screen.getByLabelText(/Household name/i)).toHaveAttribute("aria-invalid", "true");
});

test("US1: creating a household opens the household home", async () => {
  renderAt("/household/new");

  userEvent.type(screen.getByLabelText(/Household name/i), "Flat Vinohrady");
  userEvent.click(screen.getByRole("button", { name: /Create household/i }));

  expect(await screen.findByText("Household home")).toBeInTheDocument();
});

test("BR-INV-05 / 06: a valid code shows the household; joining opens it straight away", async () => {
  renderAt("/household/join?code=hk-b7rw-3x");

  expect(await screen.findByText("The Burrow")).toBeInTheDocument();
  expect(screen.getByText(/Invited by Molly W\./i)).toBeInTheDocument();
  expect(screen.getByText("You’ll join as a housemate")).toBeInTheDocument();

  userEvent.click(screen.getByRole("button", { name: /Join household/i }));
  expect(await screen.findByText("Household home")).toBeInTheDocument();
});

test("BR-INV-07: the code can be typed by hand and used only once", async () => {
  renderAt("/household/join");

  userEvent.type(screen.getByLabelText(/Invitation code/i), "HK-B7RW-3X");
  userEvent.click(screen.getByRole("button", { name: /Check code/i }));
  userEvent.click(await screen.findByRole("button", { name: /Join household/i }));
  expect(await screen.findByText("Household home")).toBeInTheDocument();

  await expect(getInvitation(null, "HK-B7RW-3X")).rejects.toMatchObject({ code: "invitation-invalid" });
});

test("BR-INV-06: an expired invitation is rejected", async () => {
  renderAt("/household/join?code=HK-4F9Q-2B");

  expect(await screen.findByText(/This invitation is invalid or has expired/i)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Create my own household/i })).toBeInTheDocument();
});
