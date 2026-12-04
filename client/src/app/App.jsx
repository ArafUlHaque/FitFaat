import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router";
import PageLoading from "@/components/PageLoading.jsx";
import AuthProvider from "@/features/auth/AuthProvider.jsx";
import LoginPage from "@/features/auth/LoginPage.jsx";
import PublicOnly from "@/features/auth/PublicOnly.jsx";
import RequireAuth from "@/features/auth/RequireAuth.jsx";
import SignupPage from "@/features/auth/SignupPage.jsx";
import { useAuth } from "@/features/auth/useAuth.js";
import HubPage from "@/features/hub/HubPage.jsx";
import LandingPage from "@/features/landing/LandingPage.jsx";
import MeasurementsPage from "@/features/measurements/MeasurementsPage.jsx";
import FeaturePlaceholderPage from "./FeaturePlaceholderPage.jsx";
import { ALL_FEATURE_PAGES, PREMIUM_PAGE } from "./navigation.js";
import NotFoundPage from "./NotFoundPage.jsx";

// The component gallery is loaded only in development, so it never ships to users.
const KitPage = import.meta.env.DEV ? lazy(() => import("./dev/KitPage.jsx")) : null;

// "/" is the landing page for visitors and the home hub once signed in (DESIGN.md → App Shell).
function HomeRoute() {
  const { status } = useAuth();
  if (status === "checking") return <PageLoading />;
  return status === "signedIn" ? <HubPage /> : <LandingPage />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<HomeRoute />} />

          {/* Only for signed-out visitors; signed-in users are sent home. */}
          <Route element={<PublicOnly />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
          </Route>

          {/* Signed-in pages. Members: swap FeaturePlaceholderPage for your page when it's ready. */}
          <Route element={<RequireAuth />}>
            {ALL_FEATURE_PAGES.map((page) => (
              <Route
                key={page.key}
                path={page.path}
                element={
                  page.key === "measurements" ? (
                    <MeasurementsPage page={page} />
                  ) : (
                    <FeaturePlaceholderPage page={page} />
                  )
                }
              />
            ))}
            <Route path={PREMIUM_PAGE.path} element={<FeaturePlaceholderPage page={PREMIUM_PAGE} />} />
          </Route>

          {/* Component gallery for checking the kit against Figma. Development builds only. */}
          {KitPage && (
            <Route
              path="/kit"
              element={
                <Suspense fallback={null}>
                  <KitPage />
                </Suspense>
              }
            />
          )}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
