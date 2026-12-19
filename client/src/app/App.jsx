import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router";
import PageLoading from "@/components/PageLoading.jsx";
import AuthProvider from "@/features/auth/AuthProvider.jsx";
import LoginPage from "@/features/auth/LoginPage.jsx";
import PublicOnly from "@/features/auth/PublicOnly.jsx";
import RequireAuth from "@/features/auth/RequireAuth.jsx";
import SignupPage from "@/features/auth/SignupPage.jsx";
import { useAuth } from "@/features/auth/useAuth.js";
import ExerciseDetailPage from "@/features/exercises/ExerciseDetailPage.jsx";
import ExerciseLibraryPage from "@/features/exercises/ExerciseLibraryPage.jsx";
import HubPage from "@/features/hub/HubPage.jsx";
import LandingPage from "@/features/landing/LandingPage.jsx";
import MealPlansPage from "@/features/meal-plans/MealPlansPage.jsx";
import ShoppingListPage from "@/features/meal-plans/ShoppingListPage.jsx";
import MeasurementsPage from "@/features/measurements/MeasurementsPage.jsx";
import AdjustProgrammePage from "@/features/programmes/AdjustProgrammePage.jsx";
import CustomProgrammePage from "@/features/programmes/CustomProgrammePage.jsx";
import NewProgrammePage from "@/features/programmes/NewProgrammePage.jsx";
import ProgrammeDetailPage from "@/features/programmes/ProgrammeDetailPage.jsx";
import ProgrammeHistoryPage from "@/features/programmes/ProgrammeHistoryPage.jsx";
import ProgrammesPage from "@/features/programmes/ProgrammesPage.jsx";
import HabitsPage from "@/features/habits/HabitsPage.jsx";
import RecipesPage from "@/features/recipes/RecipesPage.jsx";
import FeaturePlaceholderPage from "./FeaturePlaceholderPage.jsx";
import { ALL_FEATURE_PAGES, PREMIUM_PAGE } from "./navigation.js";
import NotFoundPage from "./NotFoundPage.jsx";
import FoodDiaryPage from "@/features/food-diary/FoodDiaryPage.jsx";
import FinishSummaryPage from "@/features/workouts/FinishSummaryPage.jsx";
import WorkoutSessionPage from "@/features/workouts/WorkoutSessionPage.jsx";
import WorkoutsPage from "@/features/workouts/WorkoutsPage.jsx";
import WeeklyReviewPage from "@/features/weekly-review/WeeklyReviewPage.jsx";
import PremiumPage from "@/features/premium/PremiumPage.jsx";
import ActivityPage from "@/features/activity/ActivityPage.jsx";

// The component gallery is loaded only in development, so it never ships to users.
const KitPage = import.meta.env.DEV ? lazy(() => import("./dev/KitPage.jsx")) : null;

// Feature pages that are built, by their navigation.js key.
// Members: add your page here; the rest show FeaturePlaceholderPage.
const BUILT_PAGES = {
  activity: <ActivityPage />,
  foodDiary: <FoodDiaryPage />,
  library: <ExerciseLibraryPage />,
  programmes: <ProgrammesPage />,
  workouts: <WorkoutsPage />,
  weeklyReview: <WeeklyReviewPage />,
  recipes: <RecipesPage />,
  mealPlans: <MealPlansPage />,
  habits: <HabitsPage />,
};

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

          {/* Signed-in pages. Members: add your page to BUILT_PAGES when it's ready. */}
          <Route element={<RequireAuth />}>
            {ALL_FEATURE_PAGES.map((page) => (
              <Route
                key={page.key}
                path={page.path}
                element={
                  page.key === "measurements" ? (
                    <MeasurementsPage page={page} />
                  ) : (BUILT_PAGES[page.key] ?? <FeaturePlaceholderPage page={page} />)
                }
              />
            ))}
            <Route path="/exercises/:id" element={<ExerciseDetailPage />} />
            <Route path="/workouts/:id" element={<WorkoutSessionPage />} />
            <Route path="/workouts/:id/summary" element={<FinishSummaryPage />} />
            <Route path="/programmes/new" element={<NewProgrammePage />} />
            <Route path="/programmes/custom" element={<CustomProgrammePage />} />
            <Route path="/programmes/:id" element={<ProgrammeDetailPage />} />
            <Route path="/programmes/:id/adjust" element={<AdjustProgrammePage />} />
            <Route path="/programmes/:id/history" element={<ProgrammeHistoryPage />} />
            <Route path="/meal-plans/shopping-lists/:id" element={<ShoppingListPage />} />
            <Route path={PREMIUM_PAGE.path} element={<PremiumPage />} />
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
