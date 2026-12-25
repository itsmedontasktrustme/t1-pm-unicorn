import React from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import HouseholdStartPage from "./HouseholdStartPage";
import HouseholdPage from "./HouseholdPage";
import { CurrentHouseholdProvider } from "../../logic/CurrentHousehold";
import { getInvitation, HOUSEHOLD_NAME_MAX, resetPlaceholderData } from "../../api/households";

jest.mock("../../logic/useResident", () => {
  const user = { id: "first-time-resident", fullName: "New Resident" };
  return () => ({ isLoaded: true, isSignedIn: true, user });
});

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <CurrentHouseholdProvider>
        <Routes>
          <Route path="/household/new" element={<HouseholdStartPage mode="create" />} />
          <Route path="/household/join" element={<HouseholdStartPage mode="join" />} />
          <Route path="/home" element={<HouseholdPage />} />
          <Route path="/welcome" element={<p>Welcome screen</p>} />
        </Routes>
      </CurrentHouseholdProvider>
    </MemoryRouter>
  );
}

// The placeholder API resolves on the next timer tick. Flush each effect
// separately so the membership refresh can trigger the household request.
async function loadHome() {
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
}

beforeEach(() => {
  window.localStorage.clear();
  resetPlaceholderData();
});

test("US1 5a: creating without a name shows the error from the user story", async () => {
  renderAt("/household/new");

  userEvent.click(screen.getByRole("button", { name: /Create household/i }));

  expect(await screen.findByText("Please enter a household name (max 20 characters)")).toBeInTheDocument();
  expect(screen.getByLabelText(/Household name/i)).toHaveAttribute("aria-invalid", "true");
});

test("home redirects to welcome when the resident has no memberships", async () => {
  renderAt("/home");
  await loadHome();
  expect(await screen.findByText("Welcome screen")).toBeInTheDocument();
});

test.each(["Novákovi", " Flat Vinohrady ", "A".repeat(HOUSEHOLD_NAME_MAX)])("US1: creating '%s' opens the household home", async (name) => {
  const page = renderAt("/household/new");

  userEvent.type(screen.getByLabelText(/Household name/i), name);
  userEvent.click(screen.getByRole("button", { name: /Create household/i }));

  await loadHome();
  expect(await screen.findByText(`${name.trim()} is ready!`)).toBeInTheDocument();
  page.unmount();
  renderAt("/home");
  await loadHome();
  expect(await screen.findByRole("heading", { name: name.trim() })).toBeInTheDocument();
});

test("BR-INV-05 / 06: a valid code shows the household; joining opens it straight away", async () => {
  const page = renderAt("/household/join?code=HK-B7RW-3X");

  expect(await screen.findByText("The Burrow")).toBeInTheDocument();
  expect(screen.getByText(/Invited by Molly W\./i)).toBeInTheDocument();
  expect(screen.getByText("You’ll join as a housemate")).toBeInTheDocument();

  userEvent.click(screen.getByRole("button", { name: /Join household/i }));
  await loadHome();
  expect(await screen.findByText("Welcome to The Burrow!")).toBeInTheDocument();
  page.unmount();
  renderAt("/home");
  await loadHome();
  expect(await screen.findByRole("heading", { name: "The Burrow" })).toBeInTheDocument();
});

test("BR-INV-07: the code can be typed by hand and used only once", async () => {
  renderAt("/household/join");

  userEvent.type(screen.getByLabelText(/Invitation code/i), "hkb7rw3x");
  userEvent.click(screen.getByRole("button", { name: /Check code/i }));
  userEvent.click(await screen.findByRole("button", { name: /Join household/i }));
  await loadHome();
  expect(await screen.findByText("Welcome to The Burrow!")).toBeInTheDocument();

  await expect(getInvitation(null, "HK-B7RW-3X")).rejects.toMatchObject({ code: "invitation-invalid" });
});

test("BR-INV-06: an expired invitation is rejected", async () => {
  renderAt("/household/join?code=HK-4F9Q-2B");

  expect(await screen.findByText(/This invitation is invalid or has expired/i)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Create my own household/i })).toBeInTheDocument();
});
