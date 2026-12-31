import { useState } from "react";
import { HOUSEHOLD_NAME_MAX, renameHousehold, validateHousehold } from "../../api/households";
import Sheet from "../../components/Sheet";
import { FormField } from "../../components/forms";
import useResident from "../../logic/useResident";

function RenameHouseholdSheet({ household, onClose, onSaved }) {
  const { user } = useResident();
  const [name, setName] = useState(household.originalName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const submit = async (event) => {
    event.preventDefault();
    const fields = validateHousehold(name);
    if (fields.name) {
      setError(fields.name);
      return;
    }
    setBusy(true);
    try {
      onSaved(await renameHousehold(user, household.id, name.trim()));
    } catch (err) {
      setError(err.fields?.name || err.message || "We couldn’t rename the household. Please try again.");
      setBusy(false);
    }
  };

  return (
    <Sheet open onClose={onClose} labelledBy="rename-household-title">
      <h2 id="rename-household-title">Rename household</h2>
      <form onSubmit={submit} noValidate>
        <FormField id="shared-household-name" label="Household name" error={error}
          hint="This changes the shared name for everyone. Private nicknames stay the same.">
          <input type="text" value={name} maxLength={HOUSEHOLD_NAME_MAX} disabled={busy}
            onChange={(event) => setName(event.target.value)} />
        </FormField>
        <div className="hk-sheet__actions hk-sheet__actions--two">
          <button type="button" className="hk-btn hk-btn--secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="hk-btn hk-btn--primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </Sheet>
  );
}

export default RenameHouseholdSheet;
