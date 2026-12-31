import { useCallback, useState } from "react";
import Sheet from "../../components/Sheet";
import { FormBanner, FormField } from "../../components/forms";
import { createInvitations, INVITATION_VALID_DAYS, MAX_INVITATION_BATCH } from "../../api/households";
import useResident from "../../logic/useResident";

function formatDate(iso) {
  return new Date(iso).toLocaleDateString("en-GB");
}

function InviteSheet({ open, householdId, onClose, onCreated, onCopy }) {
  const { user } = useResident();
  const [count, setCount] = useState(1);
  const [created, setCreated] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const close = useCallback(() => {
    if (busy) return;
    setCount(1);
    setCreated(null);
    setError(null);
    onClose();
  }, [busy, onClose]);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const invitations = await createInvitations(user, householdId, count);
      setCreated(invitations);
      onCreated();
    } catch (createError) {
      // BR-INV-01 — only reachable if the role changed meanwhile.
      setError(createError.code === "not-owner" ? createError.message : "We couldn’t create the invitation. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <Sheet key="ready" open={open} onClose={close} labelledBy="invite-ready-title">
        <h2 id="invite-ready-title">{created.length === 1 ? "Invitation ready" : `${created.length} invitations ready`}</h2>
        <div className="hk-share">
          {created.map(({ code, expiresAt }) => (
            <div className="hk-share__box" key={code}>
              <div className="hk-share__value">
                {code}
                <div className="hk-share__expiry">Expires on {formatDate(expiresAt)}</div>
              </div>
              <button
                type="button"
                className="hk-btn hk-btn--primary"
                aria-label={created.length > 1 ? `Copy code ${code}` : "Copy code"}
                onClick={() => onCopy(code, "Code")}
              >
                Copy code
              </button>
            </div>
          ))}
        </div>
        <div className="hk-sheet__actions">
          <button type="button" className="hk-btn hk-btn--secondary" onClick={close}>
            Done
          </button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet open={open} onClose={close} labelledBy="invite-title">
      <h2 id="invite-title">Invite a resident</h2>
      {error && <FormBanner title={error} />}
      <p>
        Each code is valid for {INVITATION_VALID_DAYS} days and can be used once. Existing codes stay valid.
        Anyone who enters a code becomes a housemate straight away.
      </p>
      <FormField id="invitation-count" label="Number of invitations">
        <select value={count} onChange={(event) => setCount(Number(event.target.value))} disabled={busy}>
          {Array.from({ length: MAX_INVITATION_BATCH }, (_, i) => <option key={i + 1}>{i + 1}</option>)}
        </select>
      </FormField>
      <div className="hk-sheet__actions hk-sheet__actions--two">
        <button type="button" className="hk-btn hk-btn--secondary" onClick={close} disabled={busy}>
          Cancel
        </button>
        <button type="button" className="hk-btn hk-btn--primary" onClick={create} disabled={busy}>
          {busy ? "Creating…" : count === 1 ? "Create invitation" : `Create ${count} invitations`}
        </button>
      </div>
    </Sheet>
  );
}

export default InviteSheet;
