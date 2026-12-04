import usePageLoadTracking from "../logic/usePageLoadTracking";
import useResident from "../logic/useResident";
import useSignOut from "../logic/useSignOut";

/*
 * Settings. For now only the account section: sign out is also offered here (HK-271),
 * because this is where residents look for it first; it is also on the profile and Welcome screen.
 */
function SettingsPage() {
  const { user } = useResident();
  const signOut = useSignOut();

  usePageLoadTracking("SettingsPage", user);

  return (
    <div className="hk-household">
      <div className="hk-household__head">
        <h2>Settings</h2>
      </div>
      <section className="hk-card hk-settings__card" aria-labelledby="settings-account">
        <h3 className="hk-card__title" id="settings-account">
          Account
        </h3>
        <p className="hk-muted">
          Signed in with Google{user?.primaryEmailAddress?.emailAddress ? ` as ${user.primaryEmailAddress.emailAddress}` : ""}.
        </p>
        <div className="hk-card__actions">
          <button type="button" className="hk-btn hk-btn--secondary" onClick={signOut}>
            Sign out
          </button>
        </div>
      </section>
    </div>
  );
}

export default SettingsPage;
