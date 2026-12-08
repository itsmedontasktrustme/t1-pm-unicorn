import { useState } from "react";
import Sheet from "../../components/Sheet";
import { FormBanner, FormField } from "../../components/forms";
import { deleteHousehold } from "../../api/households";
import useResident from "../../logic/useResident";

/*
 * HK-278 Delete household (BR-HH-60…65, US12): only the owner, confirmed by typing the name.
 * A wrong name is the resident's to fix (red, at the field); losing the owner role meanwhile
 * is not (calm banner, US12 TC-06).
 */
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

function DeleteHouseholdSheet({ open, household, otherCount, onClose, onDeleted }) {
  const { user } = useResident();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [fieldError, setFieldError] = useState(null);
  const [error, setError] = useState(null);

  const close = () => {
    setName("");
    setFieldError(null);
    setError(null);
    setBusy(false);
    onClose();
  };

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setFieldError(null);
    setError(null);
    try {
      await deleteHousehold(user, household.id, name);
      setBusy(false);
      setName("");
      onDeleted();
    } catch (deleteError) {
      setBusy(false);
      if (deleteError.code === "name-mismatch") {
        setFieldError(deleteError.message);
      } else {
        setError(deleteError);
      }
    }
  };

  return (
    <Sheet open={open} onClose={close} labelledBy="delete-household-title" role="alertdialog">
      <h2 id="delete-household-title">Delete {household.name}?</h2>
      {error &&
        (error.code === "not-owner" ? (
          <FormBanner tone="info" title={error.message} />
        ) : (
          <FormBanner title={error.message || "We couldn’t delete the household. Please try again."} />
        ))}
      <div className="hk-warn">
        <span aria-hidden="true">⚠</span>
        <span>
          <strong>This can’t be undone.</strong> The household can’t be restored.
        </span>
      </div>
      <ul className="hk-consequences">
        <li>Its tasks and invitation code are deleted for everyone.</li>
        <li>
          {otherCount > 0
            ? `${plural(otherCount, "other housemate")} ${otherCount === 1 ? "loses" : "lose"} access. They keep their other households.`
            : "You are the only housemate, nobody else is affected."}
        </li>
        <li>Its completed tasks and cookies disappear from everyone’s history.</li>
      </ul>
      <form onSubmit={submit} noValidate>
        <FormField id="delete-household-name" label="Type the household name to confirm" error={fieldError}>
          <input
            type="text"
            value={name}
            placeholder={household.name}
            autoComplete="off"
            onChange={(event) => setName(event.target.value)}
          />
        </FormField>
        <div className="hk-sheet__actions hk-sheet__actions--two">
          <button type="button" className="hk-btn hk-btn--secondary" onClick={close} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="hk-btn hk-btn--danger" disabled={busy}>
            {busy ? "Deleting…" : "Delete household"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

export default DeleteHouseholdSheet;
