import { Navigate, Outlet, useLocation } from "react-router";
import PageLoading from "@/components/PageLoading.jsx";
import { useAuth } from "./useAuth.js";

// Wraps /login and /signup. Someone already signed in goes to the page they came for, or home.
export default function PublicOnly() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "checking") return <PageLoading />;
  if (status === "signedIn") return <Navigate to={location.state?.from ?? "/"} replace />;
  return <Outlet />;
}
