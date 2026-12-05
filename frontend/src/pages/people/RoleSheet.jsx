import { useState } from "react";
import Sheet from "../../components/Sheet";
import { FormBanner } from "../../components/forms";
import { changeRole, MEMBERSHIP_MESSAGES, removeMember } from "../../api/households";
import useResident from "../../logic/useResident";
import { initials } from "../../logic/format";
import RoleChips from "../../components/ui/RoleChips";
import { trackAction } from "../../logic/HistoryTracker";

/*
 * HK-51 Manage roles (design HK-50, US4) and HK-278 removing a housemate (Business Rules 1.5).
 * Only allowed actions are offered. For the owner's own entry the actions are shown
 * disabled with the rule texts (US4 6a / 6b, BR-HH-52), so those errors cannot happen.
 */


const SUCCESS = {
  "grant-manager": (name) => `${name} is now a manager`,
  "remove-manager": (name) => `${name} is no longer a manager`,
  "hand-over-owner": (name) => `${name} is now the owner`
};

function Option({ icon, title, description, onClick, disabled = false }) {
  return (
    <button type="button" className="hk-option" onClick={onClick} disabled={disabled}>
      <span className="hk-option__icon" aria-hidden="true">
        {icon}
      </span>
      <strong>{title}</strong>
      <span className="hk-option__desc">{description}</span>
    </button>
  );
}

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

function RoleSheet({ open, member, isSelf, householdId, householdName, assignedCount = 0, onClose, onChanged }) {
  const { user } = useResident();
  const [step, setStep] = useState("options");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [gone, setGone] = useState(false);

  if (!member) {
    return null;
  }

  const name = member.name;
  const isManager = member.roles.includes("manager");

  const close = () => {
    const wasGone = gone;
    setStep("options");
    setError(null);
    setGone(false);
    setBusy(false);
    // BR-HH-57: they left meanwhile — refresh the list so they disappear.
    if (wasGone) {
      onChanged(null, { removed: true });
    } else {
      onClose();
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await removeMember(user, householdId, member.id);
      trackAction("RoleSheet", user, "remove-member");
      setStep("options");
      setBusy(false);
      onChanged(`${name} was removed from ${householdName}`, { removed: true });
    } catch (removeError) {
      setBusy(false);
      if (removeError.code === "not-housemate") {
        setGone(true);
      } else {
        setError(removeError.message || "We couldn’t remove the housemate. Please try again.");
      }
    }
  };

  const apply = async (action) => {
    setBusy(true);
    setError(null);
    try {
      await changeRole(user, householdId, member.id, action);
      trackAction("RoleSheet", user, action);
      setStep("options");
      setBusy(false);
      onChanged(SUCCESS[action](name));
    } catch (changeError) {
      setError(changeError.message || "We couldn’t change the role. Please try again.");
      setBusy(false);
    }
  };

  if (step === "remove") {
    return (
      <Sheet open={open} onClose={close} labelledBy="remove-title" role="alertdialog">
        <h2 id="remove-title">Remove {name}?</h2>
        {error && <FormBanner title={error} />}
        {gone ? (
          <>
            <FormBanner tone="info" title={MEMBERSHIP_MESSAGES.noLongerHousemate} />
            <div className="hk-sheet__actions">
              <button type="button" className="hk-btn hk-btn--secondary" onClick={close}>
                Close
              </button>
            </div>
          </>
        ) : (
          <>
            <p>
              {name} will no longer be a housemate of {householdName} and loses access to it straight away.
            </p>
            <ul className="hk-consequences">
              <li>Their roles in this household end.</li>
              <li>
                {assignedCount > 0
                  ? `${plural(assignedCount, "task")} assigned to them now ${assignedCount === 1 ? "goes" : "go"} back to TO DO without an assignee.`
                  : "They have no tasks to do here right now."}
              </li>
              <li>Their completed tasks and cookies stay in the history under their name.</li>
              <li>You can invite them again later.</li>
            </ul>
            <div className="hk-sheet__actions hk-sheet__actions--two">
              <button type="button" className="hk-btn hk-btn--secondary" onClick={() => setStep("options")} disabled={busy}>
                Cancel
              </button>
              <button type="button" className="hk-btn hk-btn--danger" onClick={remove} disabled={busy}>
                {busy ? "Removing…" : "Remove"}
              </button>
            </div>
          </>
        )}
      </Sheet>
    );
  }

  if (step === "confirm") {
    return (
      <Sheet open={open} onClose={close} labelledBy="handover-title" role="alertdialog">
        <h2 id="handover-title">Hand over ownership?</h2>
        {error && <FormBanner title={error} />}
        <p>
          <strong>{name}</strong> will become the owner and a manager of {householdName}.
        </p>
        <div className="hk-warn">
          <span aria-hidden="true">⚠</span>
          <span>
            You’ll stay in the household as a <strong>manager</strong>, but you won’t be able to invite people or change roles anymore.
            Only the new owner can undo this.
          </span>
        </div>
        <div className="hk-sheet__actions hk-sheet__actions--two">
          <button type="button" className="hk-btn hk-btn--secondary" onClick={() => setStep("options")} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="hk-btn hk-btn--primary" onClick={() => apply("hand-over-owner")} disabled={busy}>
            {busy ? "Handing over…" : "Hand over"}
          </button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet open={open} onClose={close} labelledBy="role-title">
      <div className="hk-sheet__who">
        <span className="hk-avatar" aria-hidden="true">
          {initials(name)}
        </span>
        <div>
          <strong id="role-title">
            {name}
            {isSelf ? " (you)" : ""}
          </strong>
          <span className="hk-member__roles">
            <RoleChips roles={member.roles} />
          </span>
        </div>
      </div>
      {error && <FormBanner title={error} />}

      <div className="hk-options">
        {isSelf ? (
          <>
            {/* US4 6a / 6b — explained up front instead of failing afterwards */}
            <Option icon="−" title="Remove manager role" description="The owner must always be a manager" disabled />
            <Option icon="★" title="Give up owner role" description="Hand over the owner role to another housemate first" disabled />
            <Option icon="✕" title="Leave household" description={MEMBERSHIP_MESSAGES.ownerCannotLeave} disabled />
          </>
        ) : (
          <>
            {isManager ? (
              <Option
                icon="−"
                title="Remove manager role"
                description={`${name} can still pick up and complete tasks, including the ones assigned now.`}
                onClick={() => apply("remove-manager")}
                disabled={busy}
              />
            ) : (
              <Option
                icon="+"
                title="Grant manager role"
                description={`${name} will be able to create and assign tasks.`}
                onClick={() => apply("grant-manager")}
                disabled={busy}
              />
            )}
            <Option
              icon="★"
              title="Hand over owner role"
              description={`${name} becomes the owner. You stay as a manager.`}
              onClick={() => setStep("confirm")}
              disabled={busy}
            />
            <Option
              icon="✕"
              title="Remove from household"
              description={`${name} loses access and roles here. Completed tasks and cookies stay.`}
              onClick={() => setStep("remove")}
              disabled={busy}
            />
          </>
        )}
      </div>

      <div className="hk-sheet__actions">
        <button type="button" className="hk-btn hk-btn--secondary" onClick={close} disabled={busy}>
          {isSelf ? "Close" : "Cancel"}
        </button>
      </div>
    </Sheet>
  );
}

export default RoleSheet;
