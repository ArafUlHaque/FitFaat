import { Navigate, Outlet, useLocation } from "react-router";
import PageLoading from "@/components/PageLoading.jsx";
import { useAuth } from "./useAuth.js";

// Wraps routes that need a signed-in user. Signed-out visitors go to /login, which sends
// them back to the page they wanted (location.state.from) once they log in.
// Someone who just chose Sign out goes to the landing page instead.
export default function RequireAuth() {
  const { status, signedOutOnPurpose } = useAuth();
  const location = useLocation();

  if (status === "checking") return <PageLoading />;
  if (status === "signedOut") {
    if (signedOutOnPurpose) return <Navigate to="/" replace />;
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}
