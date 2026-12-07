import { useCallback } from "react";
import { useClerk } from "@clerk/react";
import { useNavigate } from "react-router-dom";
import { logSignOut } from "./authEvents";
import useResident from "./useResident";

/*
 * Sign out (BR-RES-03), shared by the profile and the Welcome screen (HK-271).
 * The sign-out is logged first: after clerk.signOut() there is no token to prove who signed out.
 * In the local demo without a Clerk key there is no session, so it only goes to the sign-in page.
 */
function useSignOut() {
  const { user, isDemo } = useResident();
  const clerk = useClerk();
  const navigate = useNavigate();

  return useCallback(async () => {
    if (isDemo || !clerk?.signOut) {
      navigate("/sign-in");
      return;
    }
    await logSignOut(user);
    await clerk.signOut();
    navigate("/sign-in", { replace: true });
  }, [clerk, isDemo, navigate, user]);
}

export default useSignOut;
