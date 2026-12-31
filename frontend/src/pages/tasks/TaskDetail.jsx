import { useState } from "react";
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from "react-router-dom";
import cookieIcon from "../../assets/cookie.svg";
import Sheet from "../../components/Sheet";
import { FormBanner } from "../../components/forms";
import { initials } from "../../logic/format";
import { assignTask, deleteTask, markTaskDone, pickUpTask, returnTask, unassignTask } from "../../api/tasks";
import { StatusChip } from "./TaskCard";
import { announceCookiesChanged, completedText, detailDue, doneToast, isOverdue } from "./taskFormat";

/*
 * HK-78 Task detail (design HK-77) and HK-84 status / assignment controls (design HK-83).
 * Actions follow the Business Rules (section 2, HK-275): any manager edits, deletes, assigns and
 * returns the task; only the assignee marks it as done; an assignee cannot give a task back.
 * Actions the resident may not take are not offered.
 */

function Avatar({ name, size }) {
  return (
    <span className={size ? `hk-avatar hk-avatar--${size}` : "hk-avatar"} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

function ConfirmSheet({ open, title, text, cancel, confirm, busy, onCancel, onConfirm }) {
  return (
    <Sheet open={open} onClose={onCancel} labelledBy="task-confirm-title">
      <h2 id="task-confirm-title">{title}</h2>
      <p>{text}</p>
      <div className="hk-sheet__actions hk-sheet__actions--two">
        <button type="button" className="hk-btn hk-btn--secondary" onClick={onCancel}>
          {cancel}
        </button>
        <button type="button" className="hk-btn hk-btn--primary" disabled={busy} onClick={onConfirm}>
          {confirm}
        </button>
      </div>
    </Sheet>
  );
}

function AssignSheet({ open, task, members, meId, busy, onCancel, onAssign }) {
  const [choice, setChoice] = useState(task.assigneeId);
  const chosen = members.find((member) => member.id === choice);

  return (
    <Sheet open={open} onClose={onCancel} labelledBy="task-assign-title">
      <h2 id="task-assign-title">{task.assigneeId ? "Reassign task" : "Assign task"}</h2>
      <div className="hk-tasks__sheet-task">
        <strong>{task.title}</strong>
        <span className="hk-cookies">
          {task.cookies}
          <img src={cookieIcon} alt="" />
        </span>
      </div>
      <div className="hk-people-pick" role="radiogroup" aria-label="Housemate">
        {members.map((member) => (
          <label key={member.id} className={choice === member.id ? "hk-person hk-person--on" : "hk-person"}>
            <input
              type="radio"
              name="assignee"
              value={member.id}
              checked={choice === member.id}
              onChange={() => setChoice(member.id)}
            />
            <Avatar name={member.name} size="medium" />
            <span>
              {member.name}
              {member.id === meId && <small>you</small>}
              {member.id === task.assigneeId && <small>assigned now</small>}
            </span>
          </label>
        ))}
      </div>
      {task.assigneeId && chosen && chosen.id !== task.assigneeId && (
        <p className="hk-hint">{task.assigneeName} will no longer see this task in their list.</p>
      )}
      <div className="hk-sheet__actions hk-sheet__actions--two">
        <button type="button" className="hk-btn hk-btn--secondary" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className="hk-btn hk-btn--primary"
          disabled={busy || !chosen || chosen.id === task.assigneeId}
          onClick={() => onAssign(chosen)}
        >
          {chosen && chosen.id !== task.assigneeId ? `Assign to ${chosen.id === meId ? "me" : chosen.name}` : "Assign"}
        </button>
      </div>
    </Sheet>
  );
}

function Fact({ label, children, extra }) {
  return (
    <div className="hk-fact">
      <dt>{label}</dt>
      <dd>{children}</dd>
      {extra || <span />}
    </div>
  );
}

function TaskDetail() {
  const { taskId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { data, user, householdId, householdName, reload, showToast } = useOutletContext();
  const [sheet, setSheet] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const query = searchParams.toString() ? `?${searchParams}` : "";
  const backTo = `/tasks${query}`;

  const task = data.tasks.find((item) => item.id === taskId);
  const { me, members, isManager } = data;

  if (!task) {
    return (
      <div className="hk-card hk-tasks__panel">
        <Link className="hk-back" to={backTo}>
          Tasks
        </Link>
        <p>This task no longer exists.</p>
      </div>
    );
  }

  const isMine = task.assigneeId === me.id;
  const returningAssignee = members.find((member) => member.id === task.assigneeId);
  const overdue = isOverdue(task);

  const run = async (action, after) => {
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      setSheet(null);
      after?.(result);
      reload();
    } catch (actionError) {
      setSheet(null);
      setError(actionError.message);
      reload();
    } finally {
      setBusy(false);
    }
  };

  const markDone = () =>
    run(
      () => markTaskDone(user, householdId, task.id),
      ({ credited }) => {
        showToast(doneToast(credited, isMine, task.assigneeName));
        announceCookiesChanged();
      }
    );
  const pickUp = () => run(() => pickUpTask(user, householdId, task.id), () => showToast(`You picked up “${task.title}”`));

  let actions = null;
  if (task.status === "available") {
    actions = isManager ? (
      <div className="hk-tasks__actions hk-tasks__actions--two">
        <button type="button" className="hk-btn hk-btn--secondary" onClick={() => setSheet("assign")}>
          Assign
        </button>
        <button type="button" className="hk-btn hk-btn--primary" disabled={busy} onClick={pickUp}>
          Pick up task
        </button>
      </div>
    ) : (
      <div className="hk-tasks__actions">
        <button type="button" className="hk-btn hk-btn--primary" disabled={busy} onClick={pickUp}>
          Pick up task
        </button>
      </div>
    );
  } else if (task.status === "assigned" && isMine) {
    actions = (
      <>
        <div className="hk-tasks__actions">
          <button type="button" className="hk-btn hk-btn--primary" disabled={busy} onClick={markDone}>
            Mark as done
          </button>
        </div>
        {overdue && <p className="hk-hint">It can still be marked as done, but you get no cookies for it.</p>}
      </>
    );
  } else if (task.status === "assigned") {
    // BR-TASK-22: only the assignee marks it as done; a manager can still reassign it (BR-TASK-14).
    actions = (
      <div className="hk-tasks__note">
        {isManager
          ? `Only ${task.assigneeName} can mark this task as done.`
          : "Only a manager can hand this task over to someone else."}
      </div>
    );
  } else if (task.status === "done" && isManager) {
    actions = (
      <>
        <div className="hk-tasks__note">A task with the status DONE cannot be edited. Return it first to make changes.</div>
        <div className="hk-tasks__actions">
          <button type="button" className="hk-btn hk-btn--secondary" onClick={() => setSheet("return")}>
            Return task
          </button>
        </div>
      </>
    );
  }

  // BR-TASK-14 / 36: a manager reassigns the task or removes the assignee (HK-281).
  const assigneeExtra =
    isManager && task.status === "assigned" ? (
      <span className="hk-fact__extra">
        <button type="button" className="hk-link-btn" onClick={() => setSheet("assign")}>
          Reassign
        </button>
        <button
          type="button"
          className="hk-link-btn hk-link-btn--quiet"
          aria-label={`Remove ${task.assigneeName} from this task`}
          onClick={() => setSheet("unassign")}
        >
          Remove
        </button>
      </span>
    ) : null;

  return (
    <div className="hk-card hk-tasks__panel">
      <Link className="hk-back" to={backTo}>
        Tasks
      </Link>
      <div className="hk-tasks__detail">
        {error && <FormBanner title={error} />}

        <div className="hk-tasks__detail-head">
          <StatusChip status={task.status} />
          <h2>{task.title}</h2>
          {task.description ? <p className="hk-tasks__desc">{task.description}</p> : <p className="hk-hint">No description.</p>}
        </div>

        <dl className="hk-facts">
          <Fact label="Assignee" extra={assigneeExtra}>
            {task.assigneeName ? (
              <>
                <Avatar name={task.assigneeName} />
                <span>
                  {task.assigneeName}
                  {isMine && <small>you</small>}
                </span>
              </>
            ) : (
              <>
                <span className="hk-nobody" aria-hidden="true" />
                <span>
                  Nobody yet
                  <small>Anyone can pick it up</small>
                </span>
              </>
            )}
          </Fact>
          {task.status === "done" ? (
            <Fact label="Completed">
              <span>{completedText(task)}</span>
            </Fact>
          ) : (
            <Fact label="Due">
              {task.due ? (
                <span>
                  {overdue ? (
                    <span className="hk-due-late">
                      <span className="hk-due-late__icon" aria-hidden="true">!</span>
                      {detailDue(task)}
                    </span>
                  ) : (
                    detailDue(task)
                  )}
                  <small className={overdue ? "hk-due-late__note" : undefined}>
                    {overdue ? "No cookies once the due date has passed" : "Cookies only if it’s done by then"}
                  </small>
                </span>
              ) : (
                <span>
                  No due date
                  <small>Cookies whenever it’s done</small>
                </span>
              )}
            </Fact>
          )}
          <Fact label="Cookies">
            <span className="hk-cookies">
              {task.status === "done" ? `+${task.creditedCookies ?? task.cookies}` : task.cookies}
              <img src={cookieIcon} alt="" />
            </span>
            {task.status === "done" && task.assigneeName && (
              <small>credited to {isMine ? "you" : task.assigneeName}</small>
            )}
          </Fact>
        </dl>

        {actions}

        {isManager && task.status !== "done" && (
          <div className="hk-tasks__manage">
            <Link className="hk-link-btn" to={`/tasks/${task.id}/edit${query}`}>
              Edit task
            </Link>
            <button type="button" className="hk-link-btn hk-link-btn--quiet" onClick={() => setSheet("delete")}>
              Delete task
            </button>
          </div>
        )}
      </div>

      {sheet === "assign" && (
        <AssignSheet
          open
          task={task}
          members={members}
          meId={me.id}
          busy={busy}
          onCancel={() => setSheet(null)}
          onAssign={(member) =>
            run(
              () => assignTask(user, householdId, task.id, member.id),
              () => showToast(`Assigned to ${member.id === me.id ? "you" : member.name}`)
            )
          }
        />
      )}
      <ConfirmSheet
        open={sheet === "unassign"}
        title="Remove the assignee?"
        text={`“${task.title}” stays TO DO without ${task.assigneeName || "an assignee"} and becomes Available. Anyone can pick it up.`}
        cancel="Cancel"
        confirm="Remove assignee"
        busy={busy}
        onCancel={() => setSheet(null)}
        onConfirm={() => run(() => unassignTask(user, householdId, task.id), () => showToast("The task is available again"))}
      />
      <ConfirmSheet
        open={sheet === "return"}
        title="Return this task?"
        text={`“${task.title}” goes back to TO DO${returningAssignee ? ` and stays with ${returningAssignee.name}` : ""}. Its cookies are no longer counted.`}
        cancel="Cancel"
        confirm="Return task"
        busy={busy}
        onCancel={() => setSheet(null)}
        onConfirm={() =>
          run(
            () => returnTask(user, householdId, task.id),
            () => {
              showToast("Task returned");
              announceCookiesChanged();
            }
          )
        }
      />
      <ConfirmSheet
        open={sheet === "delete"}
        title="Delete this task?"
        text={`“${task.title}” disappears for everyone in ${householdName}. This cannot be undone.`}
        cancel="Keep task"
        confirm="Delete task"
        busy={busy}
        onCancel={() => setSheet(null)}
        onConfirm={() =>
          run(
            () => deleteTask(user, householdId, task.id),
            () => {
              showToast("Task deleted");
              navigate(backTo);
            }
          )
        }
      />
    </div>
  );
}

export default TaskDetail;
