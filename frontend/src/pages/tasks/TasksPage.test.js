import React from "react";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import TasksPage from "./TasksPage";
import TaskIndex from "./TaskIndex";
import TaskDetail from "./TaskDetail";
import TaskForm from "./TaskForm";
import { CurrentHouseholdProvider } from "../../logic/CurrentHousehold";
import { resetPlaceholderData } from "../../api/households";

jest.mock("@clerk/react", () => ({
  useUser: () => ({ isLoaded: false, isSignedIn: false, user: null })
}));

jest.mock("../../logic/HistoryTracker", () => ({ trackAction: () => {} }));

async function settle(rounds = 5) {
  for (let i = 0; i < rounds; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
  }
}

async function renderTasks(householdId, path = "/tasks") {
  window.localStorage.setItem("homekeeper.currentHouseholdId", householdId);
  render(
    <MemoryRouter initialEntries={[path]}>
      <CurrentHouseholdProvider>
        <Routes>
          <Route path="/tasks" element={<TasksPage />}>
            <Route index element={<TaskIndex />} />
            <Route path="new" element={<TaskForm mode="create" />} />
            <Route path=":taskId" element={<TaskDetail />} />
            <Route path=":taskId/edit" element={<TaskForm mode="edit" />} />
          </Route>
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

test("HK-72: a housemate sees open tasks with filters and no Create task", async () => {
  await renderTasks("hh-private-drive");

  expect(screen.getByRole("button", { name: "Open 4" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("link", { name: "Clean the toy room" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "+ Create task" })).not.toBeInTheDocument();

  userEvent.click(screen.getByRole("button", { name: "Done 5" }));
  await settle(1);
  expect(screen.getByRole("link", { name: "Mow the lawn" })).toBeInTheDocument();
});

test("HK-72: overdue tasks are marked and a manager can create tasks", async () => {
  await renderTasks("hh-gryffindor");

  expect(screen.getByRole("link", { name: "+ Create task" })).toBeInTheDocument();
  expect(screen.getByText("Overdue · was due yesterday")).toBeInTheDocument();
});

test("BR-TASK-12 / 23: a housemate picks up an Available task and cannot give it back", async () => {
  await renderTasks("hh-private-drive", "/tasks/t2");

  userEvent.click(screen.getByRole("button", { name: "Pick up task" }));
  await settle();

  expect(screen.getByText("You picked up “Clean the toy room”")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Give back" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Edit task" })).not.toBeInTheDocument();
});

test("HK-84 / US9: marking my task done credits the cookies", async () => {
  await renderTasks("hh-private-drive", "/tasks/t3");

  // The card in the list has the same quick action; use the one in the task panel.
  userEvent.click(screen.getAllByRole("button", { name: "Mark as done" }).pop());
  await settle();

  expect(screen.getByText(/\+2 cookies for you/)).toBeInTheDocument();
});

test("HK-75 / US5 7a: the form shows the errors from the test cases", async () => {
  await renderTasks("hh-gryffindor", "/tasks/new");

  userEvent.click(screen.getByRole("button", { name: "Create task" }));
  await settle(1);

  expect(screen.getByText("Please fix 1 field")).toBeInTheDocument();
  expect(screen.getByText("Please enter a task name (max 100 characters)")).toBeInTheDocument();
});

test("HK-75 / US5: a manager creates an Available task", async () => {
  await renderTasks("hh-gryffindor", "/tasks/new");

  userEvent.type(screen.getByLabelText(/Task name/), "Polish the trophies");
  userEvent.click(screen.getByRole("button", { name: "Create task" }));
  await settle();

  expect(screen.getByRole("heading", { name: "Polish the trophies" })).toBeInTheDocument();
  expect(screen.getByText("Nobody yet")).toBeInTheDocument();
});

test("BR-TASK-17: a DONE task offers Return task to any manager instead of Edit / Delete", async () => {
  // gc1 was completed by Ron; Harry is another manager.
  await renderTasks("hh-gryffindor", "/tasks/gc1");

  expect(screen.getByText(/A task with the status DONE cannot be edited/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Return task" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Edit task" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Delete task" })).not.toBeInTheDocument();
});

test("HK-275: any manager can change a task another manager works on; there is no responsible manager", async () => {
  await renderTasks("hh-gryffindor", "/tasks/g2");

  expect(screen.queryByText("Responsible")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Hand over responsibility" })).not.toBeInTheDocument();
  expect(screen.getByText("Only Ron W. can mark this task as done.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Edit task" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Reassign" })).toBeInTheDocument();
});

test("BR-TASK-22: a housemate sees someone else's task without actions", async () => {
  await renderTasks("hh-private-drive", "/tasks/t1");

  expect(screen.getByText("Only a manager can hand this task over to someone else.")).toBeInTheDocument();
  // The list next to it has Harry's own task with a quick action; check the task panel only.
  const panel = within(document.querySelector(".hk-tasks__panel"));
  expect(panel.queryByRole("button", { name: "Mark as done" })).not.toBeInTheDocument();
  expect(panel.queryByRole("link", { name: "Edit task" })).not.toBeInTheDocument();
});

test("HK-281 / BR-TASK-36: a manager removes the assignee and the task becomes Available", async () => {
  await renderTasks("hh-gryffindor", "/tasks/g2");

  userEvent.click(screen.getByRole("button", { name: "Remove Ron W. from this task" }));
  await settle();
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByText(/becomes Available\. Anyone can pick it up\./)).toBeInTheDocument();
  userEvent.click(dialog.getByRole("button", { name: "Remove assignee" }));
  await settle();

  expect(screen.getByText("The task is available again")).toBeInTheDocument();
  const panel = within(document.querySelector(".hk-tasks__panel"));
  expect(panel.getByText("Nobody yet")).toBeInTheDocument();
  expect(panel.getByRole("button", { name: "Pick up task" })).toBeInTheDocument();
});

test("HK-281: a housemate who is not a manager cannot remove the assignee", async () => {
  await renderTasks("hh-private-drive", "/tasks/t1");

  expect(screen.queryByRole("button", { name: /from this task/ })).not.toBeInTheDocument();
});
