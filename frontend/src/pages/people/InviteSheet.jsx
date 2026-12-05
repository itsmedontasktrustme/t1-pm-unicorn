import { useState } from "react";
import Sheet from "../../components/Sheet";
import { FormBanner } from "../../components/forms";
import { createInvitation, INVITATION_VALID_DAYS } from "../../api/households";
import useResident from "../../logic/useResident";

/*
 * Create an invitation code (Business Rules 1.3, HK-273): valid 7 days, usable once;
 * a new code replaces the household's previous one.
 */

function formatDate(iso) {
  return new Date(iso).toLocaleDateString("en-GB");
}

function InviteSheet({ open, householdId, hasCode, onClose, onCreated, onCopy }) {
  const { user } = useResident();
  const [created, setCreated] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const close = () => {
    setCreated(null);
    setError(null);
    setBusy(false);
    onClose();
  };

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const invitation = await createInvitation(user, householdId);
      setCreated(invitation);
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
      <Sheet open={open} onClose={close} labelledBy="invite-ready-title">
        <h2 id="invite-ready-title">Invitation ready</h2>
        <div className="hk-share">
          <div className="hk-share__box">
            <span className="hk-share__value">{created.code}</span>
            <button type="button" className="hk-btn hk-btn--primary" onClick={() => onCopy(created.code, "Code")}>
              Copy code
            </button>
          </div>
          <span className="hk-share__expiry">
            Expires on {formatDate(created.expiresAt)}. It can be used once — send it to the person you want to invite.
          </span>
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
        The code is valid for {INVITATION_VALID_DAYS} days and can be used once. The person who enters it becomes a housemate
        straight away.
      </p>
      {hasCode && <p className="hk-share__expiry">The household’s current code will stop working.</p>}
      <div className="hk-sheet__actions hk-sheet__actions--two">
        <button type="button" className="hk-btn hk-btn--secondary" onClick={close} disabled={busy}>
          Cancel
        </button>
        <button type="button" className="hk-btn hk-btn--primary" onClick={create} disabled={busy}>
          {busy ? "Creating…" : "Create invitation"}
        </button>
      </div>
    </Sheet>
  );
}

export default InviteSheet;
