import { use } from "react";
import { AuthContext } from "./AuthProvider.jsx";

// { user, status, signIn, signUp, signOut } from the nearest AuthProvider.
export function useAuth() {
  const auth = use(AuthContext);
  if (!auth) throw new Error("useAuth must be used inside <AuthProvider>");
  return auth;
}
