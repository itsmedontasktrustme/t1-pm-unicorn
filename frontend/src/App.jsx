import { useState } from "react";
import { useUser } from "./logic/clerk";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import wordmark from "./assets/wordmark.svg";
import homeIcon from "./assets/home-green.svg";
import tasksIcon from "./assets/tasks-green.svg";
import peopleIcon from "./assets/members-green.svg";
import settingsIcon from "./assets/settings-green.svg";
import historyIcon from "./assets/book-green.svg";
import HouseholdPage from "./pages/household/HouseholdPage";
import TasksPage from "./pages/tasks/TasksPage";
import TaskDetail from "./pages/tasks/TaskDetail";
import TaskForm from "./pages/tasks/TaskForm";
import TaskIndex from "./pages/tasks/TaskIndex";
import PeoplePage from "./pages/people/PeoplePage";
import ProfilePage from "./pages/profile/ProfilePage";
import HousemateProfilePage from "./pages/profile/HousemateProfilePage";
import SettingsPage from "./pages/SettingsPage";
import HistoryPage from "./pages/history/HistoryPage";
import NotFoundPage from "./pages/NotFoundPage";
import UiStatesPage from "./pages/UiStatesPage";
import SignInPage from "./pages/auth/SignInPage";
import SsoCallbackPage from "./pages/auth/SsoCallbackPage";
import WelcomePage from "./pages/auth/WelcomePage";
import HouseholdStartPage from "./pages/household/HouseholdStartPage";
import { CurrentHouseholdProvider, useCurrentHousehold } from "./logic/CurrentHousehold";
import { useSignInLogging } from "./logic/authEvents";
import useResident from "./logic/useResident";
import { getHousehold, HOUSEHOLD_NAME_MAX, setHouseholdNickname } from "./api/households";
import CookieCounter from "./components/shell/CookieCounter";
import ProfileLink from "./components/shell/ProfileLink";
import SessionExpired, { useSessionExpired } from "./components/shell/SessionExpired";
import "./App.css";
import "./styles/auth.css";
import "./styles/household.css";
import "./styles/people.css";
import "./styles/profile.css";
import "./styles/history.css";
import "./styles/tasks.css";

const navItems = [
  { id: "home", path: "/home", label: "Home", icon: homeIcon },
  { id: "tasks", path: "/tasks", label: "Tasks", icon: tasksIcon },
  { id: "people", path: "/people", label: "People", icon: peopleIcon },
  { id: "history", path: "/history", label: "History", icon: historyIcon },
  { id: "settings", path: "/settings", label: "Settings", icon: settingsIcon },
];

// Screens shown before the user is in the app: no header, no bottom navigation.
const GUEST_PATHS = ["/sign-in", "/sso-callback"];
// Signed-in screens before the resident is in a household: also without the app shell.
const ONBOARDING_PATHS = ["/welcome", "/household/new", "/household/join"];
// Development-only pages that must work without signing in.
const DEV_PUBLIC_PATHS = process.env.NODE_ENV !== "production" ? ["/ui-states"] : [];

// Current household under the app name; a switcher and each housemate's private nickname (HK-279).
function HouseholdSwitcher() {
  const { user } = useResident();
  const { households, current, select, refresh } = useCurrentHousehold();
  const [editing, setEditing] = useState(false);
  const [loadingNickname, setLoadingNickname] = useState(false);
  const [nickname, setNickname] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  if (!current) {
    return <div className="brand-subtitle">&nbsp;</div>;
  }

  const startEditing = async () => {
    setLoadingNickname(true);
    setError("");
    try {
      const household = await getHousehold(user, current.id);
      setNickname(household.nickname || "");
      setEditing(true);
    } catch (loadError) {
      setError(loadError.message || "Could not load the nickname.");
    } finally {
      setLoadingNickname(false);
    }
  };

  const saveNickname = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await setHouseholdNickname(user, current.id, nickname);
      refresh();
      setEditing(false);
    } catch (saveError) {
      setError(saveError.fields?.nickname || saveError.message || "Could not save the nickname.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="brand-household">
      <div className="brand-household__row">
        {households.length < 2 ? (
          <div className="brand-subtitle">{current.name}</div>
        ) : (
          <select
            className="brand-switcher"
            aria-label="Switch household"
            disabled={loadingNickname || saving}
            value={current.id}
            onChange={(event) => {
              select(event.target.value);
              setEditing(false);
              setError("");
            }}
          >
            {households.map((household) => (
              <option key={household.id} value={household.id}>
                {household.name}
              </option>
            ))}
          </select>
        )}
        <button type="button" className="brand-household__edit" aria-label={`Set nickname for ${current.name}`} onClick={startEditing} disabled={loadingNickname || editing}>
          ✎
        </button>
      </div>
      {!editing && error && <span className="brand-household__error" role="alert">{error}</span>}
      {editing && (
        <form className="brand-household__form" onSubmit={saveNickname} noValidate>
          <label htmlFor="household-nickname">Your nickname</label>
          <input
            id="household-nickname"
            value={nickname}
            maxLength={HOUSEHOLD_NAME_MAX}
            placeholder={current.originalName || current.name}
            onChange={(event) => setNickname(event.target.value)}
            autoFocus
          />
          <small>Blank uses the household’s original name.</small>
          {error && <span className="brand-household__error" role="alert">{error}</span>}
          <div>
            <button type="button" disabled={saving} onClick={() => { setEditing(false); setError(""); }}>Cancel</button>
            <button type="submit" disabled={saving}>{saving ? "Saving…" : "Save"}</button>
          </div>
        </form>
      )}
    </div>
  );
}

function AppContent() {
  const { isLoaded, isSignedIn } = useUser();
  const navigate = useNavigate();
  const location = useLocation();
  // Audit: log every new Google (Clerk) session once on the backend.
  useSignInLogging();
  // HK-94: the backend rejected the session (401) — ask to sign in again.
  const sessionExpired = useSessionExpired();
  // First path segment decides the active tab; profiles live under People.
  const section = location.pathname.split("/")[1] || "home";
  const activePage = section === "profile" ? "people" : section;

  if (GUEST_PATHS.includes(location.pathname)) {
    return (
      <Routes>
        <Route path="/sign-in" element={<SignInPage />} />
        <Route path="/sso-callback" element={<SsoCallbackPage />} />
      </Routes>
    );
  }

  if (sessionExpired) {
    return <SessionExpired />;
  }

  // Guests are sent to the sign-in page; the app shell is for signed-in residents only.
  if (isLoaded && !isSignedIn && !DEV_PUBLIC_PATHS.includes(location.pathname)) {
    return <Navigate to="/sign-in" replace />;
  }

  if (ONBOARDING_PATHS.includes(location.pathname)) {
    return (
      <Routes>
        <Route path="/welcome" element={<WelcomePage />} />
        <Route path="/household/new" element={<HouseholdStartPage mode="create" />} />
        <Route path="/household/join" element={<HouseholdStartPage mode="join" />} />
      </Routes>
    );
  }

  return (
    <div className="homekeeper-app">
      <header className="topbar">
        <div className="brand-block">
          <div className="brand-copy">
            <img src={wordmark} alt="HomeKeeper" className="brand-wordmark" />
            <HouseholdSwitcher />
          </div>
        </div>

        <div className="header-actions">
          <CookieCounter />
          <ProfileLink />
        </div>
      </header>

      <main className="content-panel">
        <Routes>
          <Route path="/" element={<Navigate to="/home" replace />} />
          <Route path="/home" element={<HouseholdPage />} />
          <Route path="/tasks" element={<TasksPage />}>
            <Route index element={<TaskIndex />} />
            <Route path="new" element={<TaskForm mode="create" />} />
            <Route path=":taskId" element={<TaskDetail />} />
            <Route path=":taskId/edit" element={<TaskForm mode="edit" />} />
          </Route>
          <Route path="/task" element={<Navigate to="/tasks" replace />} />
          <Route path="/people" element={<PeoplePage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/people/:memberId" element={<HousemateProfilePage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          {process.env.NODE_ENV !== "production" && <Route path="/ui-states" element={<UiStatesPage />} />}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>

      <nav className="bottom-nav nav-with-history" aria-label="Main navigation">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={activePage === item.id ? "nav-button active" : "nav-button"}
            onClick={() => navigate(item.path)}
          >
            <img className="nav-icon-img" src={item.icon} alt={item.label} />
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

function App() {
  return (
    <CurrentHouseholdProvider>
      <AppContent />
    </CurrentHouseholdProvider>
  );
}

export default App;
