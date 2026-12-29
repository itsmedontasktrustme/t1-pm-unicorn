/*
 * Household API.
 *
 * Calls the backend (/api, see api/client.js). Without a Clerk key (local demo) and in unit tests
 * the same functions work on placeholder data in the browser (localStorage), see USE_PLACEHOLDER_API.
 * Connected to the backend:
 *   HK-64 Create household · HK-61 Household view · HK-67 Resident / housemate profile
 *   HK-52 Roles · HK-273 Invitations (7 days, single use, joining makes a housemate straight away)
 *   HK-88 / HK-91 History overview (completed tasks and cookies)
 *   HK-278 Leaving, removing a housemate, deleting a household and the account (Business Rules 1.5, 1.6, BR-RES-08…12)
 *
 * Shapes:
 *   Household  { id, name, originalName, nickname, meId, members: Member[], tasks: Task[] }
 *              meId = id of the signed-in resident among the members (compare with it, not with the Clerk id)
 *   Member     { id, name, roles: ("owner"|"manager"|"housemate")[], cookies }
 *   Task       { id, title, description, assigneeId|null, assigneeName|null,
 *                due: ISO date-time|null, cookies, status: "available"|"assigned"|"done", creditedCookies,
 *                completedAt, markedById }  — see api/tasks.js
 *   Invitation { code, householdId, householdName, invitedBy, memberCount, expiresAt }  — preview of a code (US3)
 *   InvitationState { invitations: [{ code, expiresAt }] } — owner, newest first (HK-293)
 *   Membership { id, name, roles, cookies }  — one per household of the resident
 *   CompletedTask { id, title, memberId, markedById, completedAt: ISO, cookies }
 *   AccountDeletion { blocking: {id, name}[], deleted: {id, name}[], left: {id, name}[] }  — preview (BR-RES-08…11)
 */

import { ApiError, request, USE_PLACEHOLDER_API } from "./client";

export { ApiError };

// BR-HH-04, as the backend: the same answer for an unknown household and for somebody else's.
export const NOT_MEMBER = "You are not a housemate of this household";

const STORAGE_KEY = "homekeeper.placeholder.households.v8";
// Simulated network latency so loading states are visible; none in tests.
const LATENCY_MS = process.env.NODE_ENV === "test" ? 0 : 350;
const INVITATION_VALID_DAYS = 7;
export const MAX_INVITATION_BATCH = 10;


function daysFromNow(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

// Due date at a fixed time of day, `days` from today (negative = in the past).
function dueAt(days, hours, minutes = 0) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hours, minutes, 0, 0);
  return date.toISOString();
}

function task(id, title, assigneeId, assigneeName, due, cookies, description = "") {
  return { id, title, description, assigneeId, assigneeName, due, cookies, status: assigneeId ? "assigned" : "available" };
}

// Completed demo tasks also appear in the task list with the status Done (Done filter, HK-72).
function withDoneTasks(data) {
  data.households.forEach((household) => {
    household.completed.forEach((item) => {
      const assignee = household.members.find((member) => member.id === item.memberId);
      household.tasks.push({
        id: item.id,
        title: item.title,
        description: "",
        assigneeId: item.memberId,
        assigneeName: assignee?.name || null,
        due: null,
        cookies: item.cookies,
        status: "done",
        creditedCookies: item.cookies,
        completedAt: item.completedAt,
        markedById: item.markedById
      });
    });
  });
  return data;
}

function demoData() {
  return withDoneTasks({
    households: [
      {
        id: "hh-private-drive",
        name: "Private Drive No. 4",
        members: [
          { id: "demo-vernon", name: "Vernon D.", roles: ["owner", "manager"], cookies: 120 },
          { id: "demo-petunia", name: "Petunia D.", roles: ["manager"], cookies: 95 },
          { id: "demo-dudley", name: "Dudley D.", roles: ["housemate"], cookies: 3 },
          // Development demo resident (see logic/useResident.js) is a housemate here.
          { id: "dev-demo-resident", name: "Harry Potter", roles: ["housemate"], cookies: 64 }
        ],
        tasks: [
          task("t1", "Make roast for dinner", "demo-petunia", "Petunia D.", dueAt(0, 23, 30), 2, "Don’t forget the dessert."),
          task("t2", "Clean the toy room", null, null, dueAt(1, 20), 4, "Broken toys go in the box by the door."),
          task("t3", "Vacuum the 1st floor", "dev-demo-resident", "Harry Potter", dueAt(3, 20), 2, "Under the beds too, please."),
          task("t4", "Repaint the shed", null, null, dueAt(6, 20), 6)
        ],
        completed: [
          { id: "c1", title: "Water the plants", memberId: "demo-petunia", markedById: "demo-petunia", completedAt: daysFromNow(-1), cookies: 2 },
          { id: "c2", title: "Clean the kitchen", memberId: "demo-petunia", markedById: "demo-petunia", completedAt: daysFromNow(-2), cookies: 4 },
          { id: "c3", title: "Take out the bins", memberId: "demo-petunia", markedById: "demo-petunia", completedAt: daysFromNow(-5), cookies: 1 },
          { id: "c4", title: "Mow the lawn", memberId: "dev-demo-resident", markedById: "dev-demo-resident", completedAt: daysFromNow(-3), cookies: 5 },
          { id: "c5", title: "Wash the car", memberId: "demo-dudley", markedById: "demo-dudley", completedAt: daysFromNow(-12), cookies: 3 }
        ]
      },
      {
        // The demo resident is the owner here, to try owner-only screens (invitations, roles).
        id: "hh-gryffindor",
        name: "Gryffindor Tower",
        members: [
          { id: "dev-demo-resident", name: "Harry Potter", roles: ["owner", "manager"], cookies: 40 },
          { id: "demo-ron", name: "Ron W.", roles: ["manager"], cookies: 22 },
          { id: "demo-hermione", name: "Hermione G.", roles: ["housemate"], cookies: 0 }
        ],
        tasks: [
          task("g1", "Tidy the common room", null, null, dueAt(2, 20), 3, "Put the chess pieces away and fold the blankets by the fire."),
          task("g2", "Feed the owls", "demo-ron", "Ron W.", dueAt(1, 20), 2, "Owl treats are in the blue tin on the windowsill."),
          task("g3", "Return library books", "dev-demo-resident", "Harry Potter", dueAt(0, 23, 30), 4, "Madam Pince wants them back before the library closes."),
          task("g4", "Scrub the cauldrons", "demo-ron", "Ron W.", dueAt(-1, 18), 5),
          task("g5", "Water the Mandrakes", null, null, null, 1, "Earmuffs on!")
        ],
        completed: [
          { id: "gc1", title: "Sort the library books", memberId: "demo-ron", markedById: "demo-ron", completedAt: daysFromNow(-1), cookies: 3 },
          { id: "gc2", title: "Sweep the common room", memberId: "dev-demo-resident", markedById: "dev-demo-resident", completedAt: daysFromNow(-6), cookies: 3 }
        ]
      },
      {
        // The demo resident is not a member here: join it with the code HK-B7RW-3X (US3).
        id: "hh-burrow",
        name: "The Burrow",
        members: [
          { id: "demo-molly", name: "Molly W.", roles: ["owner", "manager"], cookies: 12 },
          { id: "demo-arthur", name: "Arthur W.", roles: ["manager"], cookies: 7 }
        ],
        tasks: [],
        completed: []
      }
    ],
    invitations: [
      // Demo codes to try the join flow: one valid, one expired (US3 3a).
      { code: "HK-4F9Q-2B", householdId: "hh-private-drive", invitedBy: "Vernon D.", expiresAt: daysFromNow(-2) },
      { code: "HK-7K2M-5P", householdId: "hh-private-drive", invitedBy: "Vernon D.", expiresAt: daysFromNow(INVITATION_VALID_DAYS) },
      { code: "HK-Q3T8-1X", householdId: "hh-gryffindor", invitedBy: "Harry Potter", expiresAt: daysFromNow(2) },
      { code: "HK-B7RW-3X", householdId: "hh-burrow", invitedBy: "Molly W.", expiresAt: daysFromNow(5) }
    ]
  });
}

function load() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (error) {
    // Storage blocked or corrupted — fall back to fresh demo data.
  }
  return demoData();
}

function save(data) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    // Ignore: data then lives only until reload.
  }
}

function delay(value) {
  return new Promise((resolve) => setTimeout(() => resolve(value), LATENCY_MS));
}

function residentOf(user) {
  return {
    id: user?.id || "anonymous",
    name: user?.fullName || user?.firstName || "You"
  };
}

function isMember(household, residentId) {
  return household.members.some((member) => member.id === residentId);
}

function householdNickname(household, residentId) {
  return household.nicknames?.[residentId] || "";
}

function householdName(household, residentId) {
  return householdNickname(household, residentId) || household.name;
}

function householdSummary(household, residentId) {
  return {
    id: household.id,
    name: householdName(household, residentId),
    originalName: household.name,
    nickname: householdNickname(household, residentId)
  };
}

/** Households the resident belongs to (a resident can be in several). */
export async function listMyHouseholds(user) {
  if (!USE_PLACEHOLDER_API) {
    return (await request(user, "GET", "/households")).households;
  }
  const { id } = residentOf(user);
  const data = load();
  return delay(data.households
    .filter((household) => isMember(household, id))
    .map((household) => ({ id: household.id, name: householdName(household, id) })));
}

export const HOUSEHOLD_NAME_MAX = 20;
export const HOUSEHOLD_MESSAGES = {
  name: "Please enter a household name (max 20 characters)",
  duplicateName: "You already own a household with this name",
  nickname: "The nickname can have at most 20 characters"
};

/** US1 5a / 5b: texts per field, empty object when the household can be created. */
export function validateHousehold(name) {
  const fields = {};
  const trimmed = typeof name === "string" ? name.trim() : "";
  if (!trimmed || trimmed.length > HOUSEHOLD_NAME_MAX) {
    fields.name = HOUSEHOLD_MESSAGES.name;
  }
  return fields;
}

function ownsHouseholdNamed(data, ownerId, name, exceptId) {
  return data.households.some((item) =>
    item.id !== exceptId &&
    item.members.some((member) => member.id === ownerId && member.roles.includes("owner")) &&
    item.name.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase()
  );
}

/** US1: create a household; the creator becomes owner and manager. */
export async function createHousehold(user, name) {
  if (!USE_PLACEHOLDER_API) {
    return (await request(user, "POST", "/households", { name })).household;
  }

  const fields = validateHousehold(name);
  if (Object.keys(fields).length > 0) {
    throw new ApiError("invalid", fields.name, 400, fields);
  }
  const trimmed = name.trim();

  const resident = residentOf(user);
  const data = load();
  if (ownsHouseholdNamed(data, resident.id, trimmed)) {
    throw new ApiError("duplicate-household-name", HOUSEHOLD_MESSAGES.duplicateName, 409, { name: HOUSEHOLD_MESSAGES.duplicateName });
  }
  const household = {
    id: `hh-${Date.now().toString(36)}`,
    name: trimmed,
    members: [{ id: resident.id, name: resident.name, roles: ["owner", "manager"], cookies: 0 }],
    tasks: []
  };
  data.households.push(household);
  save(data);
  return delay(householdSummary(household, resident.id));
}

export const INVITATION_MESSAGES = {
  onlyOwner: "Only the owner can invite residents to this household",
  invalid: "This invitation is invalid or has expired. Ask the owner for a new one.",
  alreadyHousemate: "You are already a housemate of this household"
};
export { INVITATION_VALID_DAYS };

/** "hk-7k2m-5p", " HK7K2M5P " → "HK-7K2M-5P". */
function normalizeCode(code) {
  const raw = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const body = raw.startsWith("HK") ? raw.slice(2) : raw;
  return body.length === 6 ? `HK-${body.slice(0, 4)}-${body.slice(4)}` : String(code || "").trim().toUpperCase();
}

function isValidInvitation(invitation) {
  return !invitation.usedBy && !invitation.usedAt && new Date(invitation.expiresAt) > new Date();
}

function findValidInvitation(data, code) {
  const normalized = normalizeCode(code);
  const invitation = data.invitations.find((item) => item.code === normalized);
  const household = invitation && data.households.find((item) => item.id === invitation.householdId);
  if (!household || !isValidInvitation(invitation)) {
    throw new ApiError("invitation-invalid", INVITATION_MESSAGES.invalid, 404);
  }
  return { invitation, household };
}

/** BR-INV-05: before joining, the household and the owner who created the code. Throws "invitation-invalid". */
export async function getInvitation(user, code) {
  if (!USE_PLACEHOLDER_API) {
    return (await request(user, "GET", `/invitations/${encodeURIComponent(normalizeCode(code))}`)).invitation;
  }
  let found;
  try {
    found = findValidInvitation(load(), code);
  } catch (error) {
    await delay();
    throw error;
  }
  const { invitation, household } = found;
  return delay({
    code: invitation.code,
    householdId: household.id,
    householdName: household.name,
    invitedBy: invitation.invitedBy,
    memberCount: household.members.length,
    expiresAt: invitation.expiresAt
  });
}

/** BR-INV-06 / 07 / 08: join with a valid code; the resident becomes a housemate straight away. */
export async function joinWithCode(user, code) {
  if (!USE_PLACEHOLDER_API) {
    return (await request(user, "POST", "/invitations/join", { code: normalizeCode(code) })).household;
  }
  const resident = residentOf(user);
  const data = load();
  let found;
  try {
    found = findValidInvitation(data, code);
  } catch (error) {
    await delay();
    throw error;
  }
  const { invitation, household } = found;

  if (isMember(household, resident.id)) {
    await delay();
    throw new ApiError("already-housemate", INVITATION_MESSAGES.alreadyHousemate, 409);
  }

  invitation.usedBy = resident.id;
  invitation.usedAt = new Date().toISOString();
  household.members.push({ id: resident.id, name: resident.name, roles: ["housemate"], cookies: 0 });
  save(data);
  return delay({ id: household.id, name: household.name });

}

/** Household view (HK-60): household with members and upcoming tasks. */
export async function getHousehold(user, householdId) {
  if (!USE_PLACEHOLDER_API) {
    return (await request(user, "GET", `/households/${encodeURIComponent(householdId)}`)).household;
  }
  const { id } = residentOf(user);
  const household = load().households.find((item) => item.id === householdId);

  if (!household || !isMember(household, id)) {
    await delay();
    throw new ApiError("not-member", NOT_MEMBER, 403);
  }
  return delay({ ...household, ...householdSummary(household, id), meId: id });
}

export async function renameHousehold(user, householdId, name) {
  if (!USE_PLACEHOLDER_API) {
    return (await request(user, "PATCH", `/households/${encodeURIComponent(householdId)}`, { name })).household;
  }
  const { data, household, me } = ownerContext(user, householdId, "Only the owner can edit this household");
  const fields = validateHousehold(name);
  if (fields.name) throw new ApiError("invalid", fields.name, 400, fields);
  if (ownsHouseholdNamed(data, me.id, name, householdId)) {
    throw new ApiError("duplicate-household-name", HOUSEHOLD_MESSAGES.duplicateName, 409, { name: HOUSEHOLD_MESSAGES.duplicateName });
  }
  household.name = name.trim();
  save(data);
  return delay(householdSummary(household, me.id));
}

/** HK-279: set the current resident's private household nickname. Blank clears it. */
export async function setHouseholdNickname(user, householdId, nickname) {
  if (!USE_PLACEHOLDER_API) {
    return (await request(user, "PATCH", `/households/${encodeURIComponent(householdId)}/nickname`, { nickname })).household;
  }
  const { data, household } = memberContext(user, householdId);
  const residentId = residentOf(user).id;
  const clean = String(nickname || "").trim();
  if (clean.length > HOUSEHOLD_NAME_MAX) {
    throw new ApiError("invalid", HOUSEHOLD_MESSAGES.nickname, 400, { nickname: HOUSEHOLD_MESSAGES.nickname });
  }
  household.nicknames = { ...(household.nicknames || {}) };
  if (clean) {
    household.nicknames[residentId] = clean;
  } else {
    delete household.nicknames[residentId];
  }
  save(data);
  return delay(householdSummary(household, residentId));
}

const ONLY_OWNER_ROLES = "Only the owner can change roles.";
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomCode() {
  const pick = (length) =>
    Array.from({ length }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join("");
  return `HK-${pick(4)}-${pick(2)}`;
}

function ownerContext(user, householdId, deniedMessage) {
  const { id } = residentOf(user);
  const data = load();
  const household = data.households.find((item) => item.id === householdId);
  const me = household?.members.find((member) => member.id === id);

  if (!household || !me) {
    throw new ApiError("not-member", NOT_MEMBER, 403);
  }
  if (!me.roles.includes("owner")) {
    throw new ApiError("not-owner", deniedMessage, 403);
  }
  return { data, household, me };
}

/** HK-293: all valid codes for this household, newest first. */
export async function getInvitationState(user, householdId) {
  if (!USE_PLACEHOLDER_API) {
    return request(user, "GET", `/households/${encodeURIComponent(householdId)}/invitation`);
  }
  const { data, household } = ownerContext(user, householdId, INVITATION_MESSAGES.onlyOwner);
  const invitations = data.invitations
    .filter((item) => item.householdId === household.id && isValidInvitation(item))
    .reverse()
    .map(({ code, expiresAt }) => ({ code, expiresAt }));
  return delay({ invitations, invitation: invitations[0] || null });
}

export async function createInvitations(user, householdId, count = 1) {
  if (!USE_PLACEHOLDER_API) {
    return (await request(user, "POST", `/households/${encodeURIComponent(householdId)}/invitation`, { count })).invitations;
  }
  const { data, me } = ownerContext(user, householdId, INVITATION_MESSAGES.onlyOwner);
  if (!Number.isInteger(count) || count < 1 || count > MAX_INVITATION_BATCH) {
    throw new ApiError("invalid", `Choose between 1 and ${MAX_INVITATION_BATCH} invitations.`, 400);
  }
  const usedCodes = new Set(data.invitations.map((item) => item.code));
  const expiresAt = daysFromNow(INVITATION_VALID_DAYS);
  const invitations = Array.from({ length: count }, () => {
    let code = randomCode();
    while (usedCodes.has(code)) {
      code = randomCode();
    }
    usedCodes.add(code);
    data.invitations.push({ code, householdId, invitedBy: me.name, expiresAt });
    return { code, expiresAt };
  });
  save(data);
  return delay(invitations.reverse());
}

function withRole(roles, role) {
  const next = roles.filter((item) => item !== "housemate");
  return next.includes(role) ? next : [...next, role];
}

function withoutRole(roles, role) {
  const next = roles.filter((item) => item !== role);
  return next.length > 0 ? next : ["housemate"];
}

/**
 * US4: change a housemate's role. Owner only.
 * action: "grant-manager" | "remove-manager" | "hand-over-owner"
 * Rules: the owner is always a manager (6a); there is always exactly one owner (6b);
 * after a hand-over the new owner is also a manager and the previous owner stays a manager;
 * when the manager role is removed, their assigned tasks stay with them (BR-HH-41).
 * Returns the updated household.
 */
export async function changeRole(user, householdId, memberId, action) {
  if (!USE_PLACEHOLDER_API) {
    const path = `/households/${encodeURIComponent(householdId)}/members/${encodeURIComponent(memberId)}/role`;
    return (await request(user, "POST", path, { action })).household;
  }
  const { data, household, me } = ownerContext(user, householdId, ONLY_OWNER_ROLES);
  const target = household.members.find((member) => member.id === memberId);

  if (!target) {
    throw new ApiError("not-found", "Housemate not found.");
  }

  if (action === "grant-manager") {
    // BR-HH-40 (HK-284): a role the housemate already has cannot be granted again.
    if (target.roles.includes("manager")) {
      throw new ApiError("already-has-role", "This housemate already has this role");
    }
    target.roles = withRole(target.roles, "manager");
  } else if (action === "remove-manager") {
    if (target.roles.includes("owner")) {
      throw new ApiError("owner-must-be-manager", "The owner must always be a manager");
    }
    if (!target.roles.includes("manager")) {
      throw new ApiError("does-not-have-role", "This housemate does not have this role");
    }
    // BR-HH-41: their assigned tasks stay with them.
    target.roles = withoutRole(target.roles, "manager");
  } else if (action === "hand-over-owner") {
    if (target.id === me.id) {
      throw new ApiError("hand-over-first", "Hand over the owner role to another housemate first");
    }
    if (ownsHouseholdNamed(data, target.id, household.name, household.id)) {
      throw new ApiError("duplicate-household-name", "The new owner already owns a household with this name", 409);
    }
    target.roles = ["owner", "manager"];
    me.roles = ["manager"];
  } else {
    throw new ApiError("unknown-action", `Unknown role change: ${action}`);
  }

  save(data);
  return delay({ ...household, meId: me.id });
}

/** Resident profile (HK-66): the resident's role and cookies in each household. */
export async function listMyMemberships(user) {
  if (!USE_PLACEHOLDER_API) {
    return (await request(user, "GET", "/me/households")).memberships;
  }
  const { id } = residentOf(user);
  const memberships = load()
    .households.map((household) => {
      const me = household.members.find((member) => member.id === id);
      return me ? { id: household.id, name: householdName(household, id), roles: me.roles, cookies: me.cookies } : null;
    })
    .filter(Boolean);
  return delay(memberships);
}

/** Housemate profile (HK-69): member, current tasks, recently completed, counts and whether the viewer is the owner. */
export async function getMemberProfile(user, householdId, memberId) {
  if (!USE_PLACEHOLDER_API) {
    const path = `/households/${encodeURIComponent(householdId)}/members/${encodeURIComponent(memberId)}`;
    return (await request(user, "GET", path)).profile;
  }
  const { id } = residentOf(user);
  const household = load().households.find((item) => item.id === householdId);
  const member = household?.members.find((item) => item.id === memberId);

  if (!household || !isMember(household, id) || !member) {
    await delay();
    throw new ApiError("not-found", "Housemate not found.");
  }

  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const completed = (household.completed || [])
    .filter((task) => task.memberId === memberId)
    .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
  const currentTasks = household.tasks
    .filter((task) => task.status === "assigned" && task.assigneeName === member.name)
    .sort((a, b) => new Date(a.due) - new Date(b.due));

  const viewer = household.members.find((item) => item.id === id);

  return delay({
    meId: id,
    member,
    viewerIsOwner: Boolean(viewer?.roles.includes("owner")),
    currentTasks,
    completed: completed.slice(0, 5),
    stats: {
      assignedNow: currentTasks.length,
      done: completed.length,
      doneThisWeek: completed.filter((task) => new Date(task.completedAt).getTime() >= weekAgo).length
    }
  });
}

function nameOf(household, memberId) {
  if (!memberId) {
    return "No assignee";
  }
  const person = [...household.members, ...(household.former || [])].find((member) => member.id === memberId);
  return person?.name || "Former housemate";
}

/**
 * US10 steps 2–5 (HK-90): completed tasks of one household, newest first, with assignee,
 * who marked it done and cookies, plus every housemate's total cookies.
 */
export async function listHouseholdHistory(user, householdId) {
  if (!USE_PLACEHOLDER_API) {
    return (await request(user, "GET", `/households/${encodeURIComponent(householdId)}/history`)).history;
  }
  const { id } = residentOf(user);
  const household = load().households.find((item) => item.id === householdId);

  if (!household || !isMember(household, id)) {
    await delay();
    throw new ApiError("not-member", NOT_MEMBER, 403);
  }

  const completed = (household.completed || [])
    .map((task) => ({
      ...task,
      assigneeName: nameOf(household, task.memberId),
      markedByName: nameOf(household, task.markedById || task.memberId)
    }))
    .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));

  // BR-HH-55: residents who left still count with the cookies they got here.
  const totals = [...household.members, ...(household.former || []).filter((person) => person.cookies > 0)]
    .map((member) => ({ id: member.id, name: member.name, cookies: member.cookies }))
    .sort((a, b) => b.cookies - a.cookies);

  return delay({ meId: id, householdName: householdName(household, id), completed, totals });
}

/** US10 2a–2b (HK-87): the resident's own completed tasks and cookies across all households. */
export async function listMyHistory(user) {
  if (!USE_PLACEHOLDER_API) {
    return (await request(user, "GET", "/me/history")).history;
  }
  const { id } = residentOf(user);
  const households = load().households.filter((household) => isMember(household, id));

  const perHousehold = households.map((household) => ({
    ...householdSummary(household, id),
    cookies: household.members.find((member) => member.id === id).cookies
  }));

  const completed = households
    .flatMap((household) =>
      (household.completed || [])
        .filter((task) => task.memberId === id)
        .map((task) => ({
          ...task,
          householdName: householdName(household, id),
          markedByName: nameOf(household, task.markedById || task.memberId)
        }))
    )
    .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));

  return delay({
    meId: id,
    totalCookies: perHousehold.reduce((sum, item) => sum + item.cookies, 0),
    perHousehold,
    completed
  });
}

// ---------------------------------------------------------------------------------------------
// HK-278 Leaving, removing, deleting (Business Rules 1.5 / 1.6, BR-RES-08…12)
// ---------------------------------------------------------------------------------------------

export const MEMBERSHIP_MESSAGES = {
  ownerCannotLeave: "The owner cannot leave the household. Hand over the owner role or delete the household first",
  onlyOwnerRemoves: "Only the owner can remove a housemate",
  noLongerHousemate: "This resident is no longer a housemate of this household",
  onlyOwnerDeletes: "Only the owner can delete this household",
  nameMismatch: "The household name does not match",
  handOverFirst: "Hand over the owner role in your households first"
};

function memberContext(user, householdId) {
  const { id } = residentOf(user);
  const data = load();
  const household = data.households.find((item) => item.id === householdId);
  const me = household?.members.find((member) => member.id === id);
  if (!household || !me) {
    throw new ApiError("not-member", NOT_MEMBER, 403);
  }
  return { data, household, me };
}

/** BR-HH-53 / 54 / 55: no longer a housemate, no roles, TO DO tasks lose the assignee; done tasks and cookies stay. */
function dropMember(household, member) {
  household.members = household.members.filter((item) => item.id !== member.id);
  household.former = [...(household.former || []).filter((item) => item.id !== member.id), { id: member.id, name: member.name, cookies: member.cookies }];
  household.tasks.forEach((item) => {
    if (item.status === "assigned" && item.assigneeId === member.id) {
      Object.assign(item, { assigneeId: null, assigneeName: null, status: "available" });
    }
  });
}

/** BR-HH-51 / 52: a housemate who is not the owner leaves the household. */
export async function leaveHousehold(user, householdId) {
  if (!USE_PLACEHOLDER_API) {
    await request(user, "POST", `/households/${encodeURIComponent(householdId)}/leave`);
    return;
  }
  const { data, household, me } = memberContext(user, householdId);
  if (me.roles.includes("owner")) {
    await delay();
    throw new ApiError("owner-cannot-leave", MEMBERSHIP_MESSAGES.ownerCannotLeave, 409);
  }
  dropMember(household, me);
  save(data);
  await delay();
}

/** BR-HH-50 / 52 / 57: the owner removes a housemate. Returns the updated household. */
export async function removeMember(user, householdId, memberId) {
  if (!USE_PLACEHOLDER_API) {
    const path = `/households/${encodeURIComponent(householdId)}/members/${encodeURIComponent(memberId)}`;
    return (await request(user, "DELETE", path)).household;
  }
  const { data, household, me } = memberContext(user, householdId);
  await delay();
  if (!me.roles.includes("owner")) {
    throw new ApiError("not-owner", MEMBERSHIP_MESSAGES.onlyOwnerRemoves, 403);
  }
  if (memberId === me.id) {
    throw new ApiError("owner-cannot-leave", MEMBERSHIP_MESSAGES.ownerCannotLeave, 409);
  }
  const target = household.members.find((member) => member.id === memberId);
  if (!target) {
    throw new ApiError("not-housemate", MEMBERSHIP_MESSAGES.noLongerHousemate, 409);
  }
  dropMember(household, target);
  save(data);
  return { ...household, meId: me.id };
}

/** BR-HH-60…65: the owner deletes the household after typing its name. */
export async function deleteHousehold(user, householdId, confirmName) {
  if (!USE_PLACEHOLDER_API) {
    await request(user, "DELETE", `/households/${encodeURIComponent(householdId)}`, { name: confirmName });
    return;
  }
  const { data, household, me } = memberContext(user, householdId);
  await delay();
  if (!me.roles.includes("owner")) {
    throw new ApiError("not-owner", MEMBERSHIP_MESSAGES.onlyOwnerDeletes, 403);
  }
  if (String(confirmName || "").trim() !== householdName(household, me.id)) {
    throw new ApiError("name-mismatch", MEMBERSHIP_MESSAGES.nameMismatch, 400, { name: MEMBERSHIP_MESSAGES.nameMismatch });
  }
  data.households = data.households.filter((item) => item.id !== household.id);
  data.invitations = data.invitations.filter((item) => item.householdId !== household.id);
  save(data);
}

function deletionPreview(data, residentId) {
  const mine = data.households.filter((household) => isMember(household, residentId));
  const pick = (household) => ({ id: household.id, name: householdName(household, residentId) });
  const alone = (household) => household.members.length === 1;
  const owns = (household) => household.members.find((member) => member.id === residentId).roles.includes("owner");
  return {
    blocking: mine.filter((household) => owns(household) && !alone(household)).map(pick),
    deleted: mine.filter(alone).map(pick),
    left: mine.filter((household) => !alone(household)).map(pick)
  };
}

export const NICKNAME_MAX = 20;
export const NICKNAME_MESSAGE = "Please enter a nickname (max 20 characters)";

/** BR-RES-05 default: the first word of the Google name, at most 20 characters. */
export function defaultNickname(name) {
  const first = String(name || "").trim().split(/\s+/)[0];
  return Array.from(first || "Resident").slice(0, NICKNAME_MAX).join("");
}

/** HK-280 / HK-129: the signed-in resident — name and e-mail from Google, and the nickname. */
export async function getMyProfile(user) {
  if (!USE_PLACEHOLDER_API) {
    return (await request(user, "GET", "/me")).resident;
  }
  const { id, name } = residentOf(user);
  const data = load();
  return delay({
    id,
    name,
    email: user?.primaryEmailAddress?.emailAddress || null,
    nickname: data.nicknames?.[id] || defaultNickname(name)
  });
}

/** BR-RES-05: the resident changes their nickname (1–20 characters after trimming, not unique). */
export async function updateNickname(user, nickname) {
  if (!USE_PLACEHOLDER_API) {
    return (await request(user, "PATCH", "/me", { nickname })).resident;
  }
  const value = typeof nickname === "string" ? nickname.trim() : "";
  if (Array.from(value).length < 1 || Array.from(value).length > NICKNAME_MAX) {
    throw new ApiError("invalid", NICKNAME_MESSAGE, 400, { nickname: NICKNAME_MESSAGE });
  }
  const { id } = residentOf(user);
  const data = load();
  data.nicknames = { ...(data.nicknames || {}), [id]: value };
  // Others see the nickname everywhere (BR-RES-06).
  data.households.forEach((household) => {
    household.members.forEach((member) => {
      if (member.id === id) {
        member.name = value;
      }
    });
    (household.tasks || []).forEach((task) => {
      if (task.assigneeId === id) {
        task.assigneeName = value;
      }
    });
  });
  save(data);
  return getMyProfile(user);
}

/** BR-RES-08…11: what deleting the account would do; `blocking` non-empty = not possible yet (BR-RES-09). */
export async function getAccountDeletionPreview(user) {
  if (!USE_PLACEHOLDER_API) {
    return (await request(user, "GET", "/me/deletion")).deletion;
  }
  return delay(deletionPreview(load(), residentOf(user).id));
}

/** BR-RES-08…12: delete the account; sole-member households go with it, the others are left. */
export async function deleteAccount(user) {
  if (!USE_PLACEHOLDER_API) {
    await request(user, "DELETE", "/me");
    return;
  }
  const { id } = residentOf(user);
  const data = load();
  const preview = deletionPreview(data, id);
  await delay();
  if (preview.blocking.length > 0) {
    throw new ApiError("owner-of-households", MEMBERSHIP_MESSAGES.handOverFirst, 409);
  }
  const deletedIds = new Set(preview.deleted.map((household) => household.id));
  data.households = data.households.filter((household) => !deletedIds.has(household.id));
  data.invitations = data.invitations.filter((item) => !deletedIds.has(item.householdId));
  data.households.forEach((household) => {
    const me = household.members.find((member) => member.id === id);
    if (me) {
      dropMember(household, me);
    }
  });
  save(data);
}

/** Shared with api/tasks.js (same placeholder storage). Not part of the future HTTP API. */
export const placeholderStore = { load, save, delay, residentOf, isMember };

/** Development helper: forget all placeholder data. */
export function resetPlaceholderData() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    // ignore
  }
}
