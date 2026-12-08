import { resetPlaceholderData } from "./households";
import {
  assignTask,
  createTask,
  deleteTask,
  listTasks,
  markTaskDone,
  MESSAGES,
  pickUpTask,
  returnTask,
  updateTask,
  validateTask
} from "./tasks";

const harry = { id: "dev-demo-resident", fullName: "Harry Potter" };
// Harry is owner + manager; Ron is the second manager. g2 and g4 are assigned to Ron, g3 to Harry,
// gc1 (Ron) and gc2 (Harry) are DONE.
const GRYFFINDOR = "hh-gryffindor";
// Harry is a housemate; t3 is assigned to Harry, t1 to Petunia, t2 is Available.
const PRIVET = "hh-private-drive";
const DAY = 24 * 60 * 60 * 1000;

beforeEach(() => {
  window.localStorage.clear();
  resetPlaceholderData();
});

test("BR-TASK-02 / 07 / 31: texts from the business rules; a past due date is rejected", () => {
  const now = new Date("2026-11-14T12:00:00");
  const { fields } = validateTask({ title: "  ", due: "2026-11-13T18:00:00", cookies: "-1", description: "x".repeat(2001) }, { now });
  expect(fields).toEqual({
    title: "Please enter a task name (max 100 characters)",
    due: "The due date can’t be in the past",
    cookies: "The number of cookies must be a whole number from 1 to 100",
    description: "The description can have at most 2000 characters"
  });
  expect(validateTask({ title: "x".repeat(101) }).fields.title).toBe(MESSAGES.name);
});

test("BR-TASK-07: cookies are a whole number from 1 to 100, 1 by default", () => {
  for (const cookies of ["0", "101", "2.5", "abc"]) {
    expect(validateTask({ title: "X", cookies }).fields.cookies).toBe(MESSAGES.cookies);
  }
  expect(validateTask({ title: "X", cookies: "1" }).fields.cookies).toBeUndefined();
  expect(validateTask({ title: "X", cookies: "100" }).fields.cookies).toBeUndefined();
  expect(validateTask({ title: "X", cookies: "" }).value.cookies).toBe(1);
});

test("BR-TASK-10 / 11: without an assignee the task is Available, with one it is Assigned", async () => {
  const free = await createTask(harry, GRYFFINDOR, { title: "Polish the trophies" });
  expect(free.status).toBe("available");

  const assigned = await createTask(harry, GRYFFINDOR, { title: "Fix the stairs", assigneeId: "demo-ron" });
  expect(assigned).toMatchObject({ status: "assigned", assigneeName: "Ron W." });
});

test("BR-TASK-05: the assignee must be a housemate of the household", async () => {
  await expect(createTask(harry, GRYFFINDOR, { title: "X", assigneeId: "demo-vernon" })).rejects.toThrow(MESSAGES.notHousemate);
});

test("BR-TASK-03: a housemate cannot create, edit, delete, assign or return tasks", async () => {
  await expect(createTask(harry, PRIVET, { title: "X" })).rejects.toMatchObject({ code: "not-manager" });
  await expect(updateTask(harry, PRIVET, "t2", { title: "X" })).rejects.toThrow(MESSAGES.notManagerEdit);
  await expect(deleteTask(harry, PRIVET, "t2")).rejects.toThrow(MESSAGES.notManagerDelete);
  await expect(assignTask(harry, PRIVET, "t2", harry.id)).rejects.toThrow(MESSAGES.notManagerAssign);
});

test("HK-275: any manager edits, reassigns and deletes a task, also one another manager works on", async () => {
  expect(await updateTask(harry, GRYFFINDOR, "g2", { title: "Feed all the owls", cookies: 3 })).toMatchObject({ title: "Feed all the owls" });
  expect(await assignTask(harry, GRYFFINDOR, "g2", "demo-hermione")).toMatchObject({ assigneeName: "Hermione G." });
  await expect(deleteTask(harry, GRYFFINDOR, "g2")).resolves.toBe(true);
});

test("BR-TASK-12 / 20: pick up an Available task; one with an assignee cannot be picked up", async () => {
  const picked = await pickUpTask(harry, PRIVET, "t2");
  expect(picked).toMatchObject({ status: "assigned", assigneeId: harry.id });

  await expect(pickUpTask(harry, PRIVET, "t1")).rejects.toThrow(MESSAGES.alreadyAssigned);
});

test("BR-TASK-22 / 27: only the assignee marks a task as done, and only with an assignee", async () => {
  await expect(markTaskDone(harry, PRIVET, "t1")).rejects.toThrow(MESSAGES.onlyAssigneeDone);
  await expect(markTaskDone(harry, GRYFFINDOR, "g5")).rejects.toThrow(MESSAGES.assignFirst);

  const { credited, task } = await markTaskDone(harry, PRIVET, "t3");
  expect(credited).toBe(2);
  expect(task).toMatchObject({ status: "done", creditedCookies: 2, markedById: harry.id });
});

test("BR-CK-02: no cookies when it is marked as done after the due date", async () => {
  const late = await markTaskDone(harry, PRIVET, "t3", new Date(Date.now() + 10 * DAY));
  expect(late.credited).toBe(0);
});

test("BR-TASK-04 / 06 / 21: a DONE task cannot be edited, deleted or assigned; any manager returns it (BR-TASK-17)", async () => {
  await expect(assignTask(harry, GRYFFINDOR, "gc1", harry.id)).rejects.toThrow(MESSAGES.doneNoAssign);
  await expect(updateTask(harry, GRYFFINDOR, "gc1", { title: "X" })).rejects.toThrow(MESSAGES.doneNoEdit);
  await expect(deleteTask(harry, GRYFFINDOR, "gc1")).rejects.toThrow(MESSAGES.doneNoDelete);

  // gc1 was completed by Ron; Harry is another manager and can still return it.
  const returned = await returnTask(harry, GRYFFINDOR, "gc1");
  expect(returned).toMatchObject({ status: "assigned", assigneeId: "demo-ron", creditedCookies: 0 });
});

test("BR-TASK-26: a housemate cannot return a DONE task", async () => {
  await markTaskDone(harry, PRIVET, "t3");
  await expect(returnTask(harry, PRIVET, "t3")).rejects.toThrow(MESSAGES.onlyManagerReturns);
  const { tasks } = await listTasks(harry, PRIVET);
  expect(tasks.find((task) => task.id === "t3").status).toBe("done");
});
