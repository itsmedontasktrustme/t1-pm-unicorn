import { useEffect, useState } from "react";
import Sheet from "../../components/Sheet";
import { FormBanner } from "../../components/forms";
import { Spinner } from "../../components/states";
import { deleteAccount, getAccountDeletionPreview, MEMBERSHIP_MESSAGES } from "../../api/households";
import useResident from "../../logic/useResident";
import useSignOut from "../../logic/useSignOut";

/*
 * HK-278 Delete account (BR-RES-08…12). Before confirming, the resident sees which households
 * are deleted with the account (only housemate there) and which they leave. While they own a
 * household with other housemates, deletion is not possible (BR-RES-09) — explained calmly,
 * with the households to hand over.
 */
function Places({ items }) {
  return (
    <ul className="hk-consequences__places">
      {items.map((item) => (
        <li key={item.id}>{item.name}</li>
      ))}
    </ul>
  );
}

function DeleteAccountSheet({ open, onClose }) {
  const { user } = useResident();
  const signOut = useSignOut();
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open || !user) {
      return undefined;
    }
    let active = true;
    setPreview(null);
    setError(null);
    getAccountDeletionPreview(user)
      .then((data) => active && setPreview(data))
      .catch((loadError) => active && setError(loadError.message || "We couldn’t check your households. Please try again."));
    return () => {
      active = false;
    };
  }, [open, user]);

  const close = () => {
    setBusy(false);
    setError(null);
    onClose();
  };

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await deleteAccount(user);
      await signOut();
    } catch (deleteError) {
      setBusy(false);
      setError(deleteError.message || "We couldn’t delete your account. Please try again.");
    }
  };

  const blocked = preview && preview.blocking.length > 0;

  return (
    <Sheet open={open} onClose={close} labelledBy="delete-account-title" role="alertdialog">
      <h2 id="delete-account-title">Delete your account?</h2>
      {error && <FormBanner title={error} />}

      {!preview && !error && (
        <p className="hk-muted" role="status">
          <Spinner /> Checking your households…
        </p>
      )}

      {blocked && (
        <>
          <FormBanner tone="info" title={MEMBERSHIP_MESSAGES.handOverFirst}>
            You are the owner of households with other housemates. Hand the owner role to one of them in People, then come back.
          </FormBanner>
          <Places items={preview.blocking} />
          <div className="hk-sheet__actions">
            <button type="button" className="hk-btn hk-btn--secondary" onClick={close}>
              Close
            </button>
          </div>
        </>
      )}

      {preview && !blocked && (
        <>
          <div className="hk-warn">
            <span aria-hidden="true">⚠</span>
            <span>
              <strong>This can’t be undone.</strong>
            </span>
          </div>
          {preview.deleted.length > 0 && (
            <>
              <p className="hk-consequences__group">Deleted with your account — you are the only housemate</p>
              <Places items={preview.deleted} />
            </>
          )}
          {preview.left.length > 0 && (
            <>
              <p className="hk-consequences__group">You’ll leave</p>
              <Places items={preview.left} />
            </>
          )}
          <ul className="hk-consequences">
            {preview.left.length > 0 && <li>Tasks assigned to you there go back to TO DO without an assignee.</li>}
            {preview.left.length > 0 && <li>Your completed tasks and cookies stay in their history under your nickname.</li>}
            <li>Your name and e-mail are deleted.</li>
            <li>Signing in with Google again creates a new, empty account.</li>
          </ul>
          <div className="hk-sheet__actions hk-sheet__actions--two">
            <button type="button" className="hk-btn hk-btn--secondary" onClick={close} disabled={busy}>
              Cancel
            </button>
            <button type="button" className="hk-btn hk-btn--danger" onClick={confirm} disabled={busy}>
              {busy ? "Deleting…" : "Delete account"}
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}

export default DeleteAccountSheet;
