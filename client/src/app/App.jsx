import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import NotFoundPage from "./NotFoundPage.jsx";

// The component gallery is loaded only in development, so it never ships to users.
const KitPage = import.meta.env.DEV ? lazy(() => import("./dev/KitPage.jsx")) : null;

// Routes are added here as pages are built: landing and auth next, then each feature.
export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Until the landing page exists, the home route shows the component kit. */}
        <Route path="/" element={<Navigate to="/kit" replace />} />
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
    </BrowserRouter>
  );
}
