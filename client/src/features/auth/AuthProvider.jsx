import { createContext, useCallback, useEffect, useMemo, useState } from "react";
import { clearToken, getToken, setToken, SIGNED_OUT_EVENT } from "@/services/api.js";
import * as authService from "./authService.js";

export const AuthContext = createContext(null);

/**
 * Knows who is signed in, for every page (read it with useAuth()).
 *
 * status:
 *   "checking"  – a token is stored and we're asking the server who it belongs to
 *   "signedIn"  – `user` is set
 *   "signedOut" – no token, or the server rejected it
 *
 * signedOutOnPurpose is true after the user chose Sign out. RequireAuth then sends them
 * to the landing page; otherwise (for example, an expired token) it sends them to login
 * and back to the page they were on.
 */
export default function AuthProvider({ children }) {
  const [state, setState] = useState(() => ({
    user: null,
    status: getToken() ? "checking" : "signedOut",
    signedOutOnPurpose: false,
  }));

  // On start, turn a stored token back into a user. A rejected token is cleared by apiRequest.
  // If the server can't be reached we keep the token and show the user as signed out for now;
  // the next page load tries again.
  useEffect(() => {
    if (!getToken()) return;
    const controller = new AbortController();
    authService
      .getMe({ signal: controller.signal })
      .then(({ user }) => setState({ user, status: "signedIn", signedOutOnPurpose: false }))
      .catch((error) => {
        if (error.name === "AbortError") return;
        setState({ user: null, status: "signedOut", signedOutOnPurpose: false });
      });
    return () => controller.abort();
  }, []);

  // apiRequest fires this when any request's token is rejected (for example, it expired).
  useEffect(() => {
    const handleSignedOut = () => setState({ user: null, status: "signedOut", signedOutOnPurpose: false });
    window.addEventListener(SIGNED_OUT_EVENT, handleSignedOut);
    return () => window.removeEventListener(SIGNED_OUT_EVENT, handleSignedOut);
  }, []);

  // Login and register both answer { user, token }: save the token and the user is signed in.
  const signIn = useCallback(async (credentials) => {
    const { user, token } = await authService.login(credentials);
    setToken(token);
    setState({ user, status: "signedIn", signedOutOnPurpose: false });
    return user;
  }, []);

  const signUp = useCallback(async (details) => {
    const { user, token } = await authService.register(details);
    setToken(token);
    setState({ user, status: "signedIn", signedOutOnPurpose: false });
    return user;
  }, []);

  const signOut = useCallback(() => {
    clearToken();
    setState({ user: null, status: "signedOut", signedOutOnPurpose: true });
  }, []);

  const value = useMemo(
    () => ({ ...state, signIn, signUp, signOut }),
    [state, signIn, signUp, signOut],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
