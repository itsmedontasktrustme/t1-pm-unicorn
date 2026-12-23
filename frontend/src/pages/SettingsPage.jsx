import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getHousehold, MEMBERSHIP_MESSAGES } from "../api/households";
import { Toast } from "../components/forms";
import RoleChips from "../components/ui/RoleChips";
import { useCurrentHousehold } from "../logic/CurrentHousehold";
import usePageLoadTracking from "../logic/usePageLoadTracking";
import useResident from "../logic/useResident";
import useSignOut from "../logic/useSignOut";
import DeleteAccountSheet from "./settings/DeleteAccountSheet";
import DeleteHouseholdSheet from "./settings/DeleteHouseholdSheet";
import LeaveSheet from "./settings/LeaveSheet";
import RenameHouseholdSheet from "./settings/RenameHouseholdSheet";

/*
 * Settings.
 * - Household (HK-278): a housemate leaves the open household (BR-HH-51); the owner cannot leave
 *   (BR-HH-52, explained up front) and can delete it (BR-HH-60, US12 "household settings").
 * - Account (HK-271, HK-278): sign out; delete the account (BR-RES-08).
 */
function HouseholdCard({ household, me, onLeave, onDelete, onRename }) {
  const isOwner = me.roles.includes("owner");
  return (
    <section className="hk-card hk-settings__card" aria-labelledby="settings-household">
      <div className="hk-settings__heading">
        <h3 className="hk-card__title" id="settings-household">{household.name}</h3>
        {onRename && (
          <button type="button" className="hk-btn hk-btn--secondary" onClick={onRename}>Rename household</button>
        )}
      </div>
      {household.nickname && <p className="hk-muted">Shared name: {household.originalName}</p>}
      <p className="hk-settings__roles">
        <span className="hk-muted">Your roles</span>
        <span className="hk-member__roles">
          <RoleChips roles={me.roles} />
        </span>
      </p>
      {isOwner ? (
        <>
          <p className="hk-muted">
            {MEMBERSHIP_MESSAGES.ownerCannotLeave}. You can hand it over in <Link to="/people">People</Link>.
          </p>
          <div className="hk-card__actions hk-settings__actions">
            <button type="button" className="hk-btn hk-btn--secondary" disabled>
              Leave household
            </button>
            <button type="button" className="hk-btn hk-btn--danger-quiet" onClick={onDelete}>
              Delete household
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="hk-muted">You can leave this household. Your completed tasks and cookies stay with the household.</p>
          <div className="hk-card__actions hk-settings__actions">
            <button type="button" className="hk-btn hk-btn--danger-quiet" onClick={onLeave}>
              Leave household
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function SettingsPage() {
  const { user } = useResident();
  const signOut = useSignOut();
  const navigate = useNavigate();
  const { current, households, refresh } = useCurrentHousehold();
  const [household, setHousehold] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [toast, setToast] = useState(null);
  const currentId = current?.id;

  usePageLoadTracking("SettingsPage", user);

  const closeSheet = useCallback(() => setSheet(null), []);
  const closeToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!currentId || !user) {
      setHousehold(null);
      return undefined;
    }
    let active = true;
    getHousehold(user, currentId)
      .then((data) => active && setHousehold(data))
      .catch(() => active && setHousehold(null));
    return () => {
      active = false;
    };
  }, [currentId, user]);

  // After leaving or deleting: the household is gone for this resident; open another one or Welcome.
  const gone = (message) => {
    setSheet(null);
    setHousehold(null);
    refresh();
    if ((households?.length || 0) <= 1) {
      navigate("/welcome", { replace: true });
      return;
    }
    setToast(message);
  };

  const me = household && household.id === currentId ? household.members.find((member) => member.id === household.meId) : null;
  const canRename = me?.roles.includes("owner") || me?.roles.includes("manager");

  return (
    <div className="hk-household">
      <div className="hk-household__head">
        <h2>Settings</h2>
      </div>
      <div className="hk-settings">
        {me && (
          <HouseholdCard
            household={household}
            me={me}
            onLeave={() => setSheet("leave")}
            onDelete={() => setSheet("delete")}
            onRename={canRename ? () => setSheet("rename") : null}
          />
        )}
        <section className="hk-card hk-settings__card" aria-labelledby="settings-account">
          <h3 className="hk-card__title" id="settings-account">
            Account
          </h3>
          <p className="hk-muted">
            Signed in with Google{user?.primaryEmailAddress?.emailAddress ? ` as ${user.primaryEmailAddress.emailAddress}` : ""}.
          </p>
          <div className="hk-card__actions hk-settings__actions">
            <button type="button" className="hk-btn hk-btn--secondary" onClick={signOut}>
              Sign out
            </button>
            <button type="button" className="hk-btn hk-btn--danger-quiet" onClick={() => setSheet("account")}>
              Delete account
            </button>
          </div>
        </section>
      </div>

      {me && (
        <>
          {canRename && sheet === "rename" && (
            <RenameHouseholdSheet household={household} onClose={closeSheet} onSaved={(updated) => {
              setHousehold((previous) => previous?.id === updated.id ? { ...previous, ...updated } : previous);
              closeSheet();
              refresh();
              setToast(`Household renamed to ${updated.originalName}`);
            }} />
          )}
          <LeaveSheet
            open={sheet === "leave"}
            household={household}
            assignedCount={household.tasks.filter((item) => item.status === "assigned" && item.assigneeId === me.id).length}
            onClose={closeSheet}
            onLeft={() => gone(`You left ${household.name}`)}
          />
          <DeleteHouseholdSheet
            open={sheet === "delete"}
            household={household}
            otherCount={household.members.length - 1}
            onClose={closeSheet}
            onDeleted={() => gone(`${household.name} was deleted`)}
          />
        </>
      )}
      <DeleteAccountSheet open={sheet === "account"} onClose={closeSheet} />
      <Toast message={toast} onClose={closeToast} />
    </div>
  );
}

export default SettingsPage;
