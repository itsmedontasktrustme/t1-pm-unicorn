import { useEffect, useState } from "react";
import { getMyProfile, updateNickname } from "../../api/households";
import { FormField } from "../../components/forms";

/*
 * HK-280 / HK-129 (BR-RES-05 … 07): the nickname is the only name other residents see.
 * The resident edits it here; the full name and e-mail above are visible only to them.
 */
function NicknameEditor({ user, onSaved }) {
  const [nickname, setNickname] = useState(null);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getMyProfile(user)
      .then((profile) => active && setNickname(profile.nickname))
      .catch(() => active && setNickname(""));
    return () => {
      active = false;
    };
  }, [user]);

  if (nickname === null) {
    return null;
  }

  const start = () => {
    setValue(nickname);
    setError(null);
    setEditing(true);
  };

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const profile = await updateNickname(user, value);
      setNickname(profile.nickname);
      setEditing(false);
      onSaved?.(profile.nickname);
    } catch (saveError) {
      setError(saveError.fields?.nickname || saveError.message);
    } finally {
      setBusy(false);
    }
  };

  if (editing) {
    return (
      <form className="hk-nickname hk-nickname--editing" onSubmit={submit} noValidate>
        <FormField id="nickname" label="Nickname" required hint="1–20 characters. Housemates see only this name." error={error}>
          <input type="text" value={value} autoComplete="nickname" onChange={(event) => setValue(event.target.value)} />
        </FormField>
        <div className="hk-nickname__actions">
          <button type="button" className="hk-btn hk-btn--secondary" onClick={() => setEditing(false)} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="hk-btn hk-btn--primary" disabled={busy}>
            Save
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="hk-nickname">
      <div>
        <span className="hk-nickname__label">Nickname</span>
        <strong className="hk-nickname__value">{nickname}</strong>
        <span className="hk-nickname__hint">Housemates see only this name</span>
      </div>
      <button type="button" className="hk-link-btn" onClick={start} aria-label="Edit nickname">
        Edit
      </button>
    </div>
  );
}

export default NicknameEditor;
