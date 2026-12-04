import { useState } from "react";
import Sheet from "../../components/Sheet";
import { FormBanner } from "../../components/forms";
import { leaveHousehold } from "../../api/households";
import useResident from "../../logic/useResident";

/*
 * HK-278 Leave household (BR-HH-51, 53–56, 59): a housemate who is not the owner leaves.
 * The owner never gets here — the Settings card explains BR-HH-52 instead.
 */
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

function LeaveSheet({ open, household, assignedCount, onClose, onLeft }) {
  const { user } = useResident();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const close = () => {
    setError(null);
    setBusy(false);
    onClose();
  };

  const leave = async () => {
    setBusy(true);
    setError(null);
    try {
      await leaveHousehold(user, household.id);
      setBusy(false);
      onLeft();
    } catch (leaveError) {
      setBusy(false);
      setError(leaveError.message || "We couldn’t leave the household. Please try again.");
    }
  };

  return (
    <Sheet open={open} onClose={close} labelledBy="leave-title" role="alertdialog">
      <h2 id="leave-title">Leave {household.name}?</h2>
      {error && <FormBanner title={error} />}
      <p>You’ll no longer be a housemate and lose access to it straight away.</p>
      <ul className="hk-consequences">
        <li>Your roles in this household end.</li>
        <li>
          {assignedCount > 0
            ? `${plural(assignedCount, "task")} assigned to you now ${assignedCount === 1 ? "goes" : "go"} back to TO DO without an assignee.`
            : "You have no tasks to do here right now."}
        </li>
        <li>Your completed tasks and cookies stay in the household’s history.</li>
        <li>To come back, you need a new invitation code. You’ll join as a housemate without roles.</li>
      </ul>
      <div className="hk-sheet__actions hk-sheet__actions--two">
        <button type="button" className="hk-btn hk-btn--secondary" onClick={close} disabled={busy}>
          Cancel
        </button>
        <button type="button" className="hk-btn hk-btn--danger" onClick={leave} disabled={busy}>
          {busy ? "Leaving…" : "Leave household"}
        </button>
      </div>
    </Sheet>
  );
}

export default LeaveSheet;
