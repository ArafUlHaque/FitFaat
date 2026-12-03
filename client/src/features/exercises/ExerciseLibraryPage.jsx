import { useSearchParams } from "react-router";
import AlertBanner from "@/components/AlertBanner.jsx";
import FeatureHeader from "@/components/FeatureHeader.jsx";
import PageContainer from "@/components/PageContainer.jsx";
import Tabs from "@/components/Tabs.jsx";
import { featurePage, groupNavPills } from "@/app/navigation.js";
import { useAuth } from "@/features/auth/useAuth.js";
import AllExercisesPanel from "./AllExercisesPanel.jsx";
import FavouritesPanel from "./FavouritesPanel.jsx";
import { changeLibraryQuery, readLibraryQuery } from "./libraryQuery.js";
import { useFavourites } from "./useFavourites.js";

const LIBRARY = featurePage("library");

// Exercise library (requirement 4.1, Figma section 63:1003) at /exercises.
// The tab, search, filters and page live in the URL (see libraryQuery.js).
export default function ExerciseLibraryPage() {
  const { user, signOut } = useAuth();
  const [params, setParams] = useSearchParams();
  const query = readLibraryQuery(params);
  // Loaded once here, so both tabs and every heart share the same list.
  const favourites = useFavourites();

  // Starts from the address bar as it is right now, not as it was when this render happened,
  // so the delayed search can't undo a filter picked in the meantime.
  function updateQuery(changes, options) {
    setParams(changeLibraryQuery(new URLSearchParams(window.location.search), changes), options);
  }
  const showTab = (tab) => updateQuery({ tab: tab === "favourites" ? tab : "" });

  return (
    <div className="min-h-dvh">
      <title>Exercise library · FitFaat</title>
      <FeatureHeader
        group={LIBRARY.group.label}
        page={LIBRARY.title}
        pages={groupNavPills(LIBRARY.group)}
        user={user}
        onSignOut={signOut}
      />

      <PageContainer as="main" className="flex flex-col gap-6 pt-10 pb-16">
        <h1 className="text-h2 text-primary md:text-h1">{LIBRARY.title}</h1>
        <Tabs
          label="Exercise views"
          panelId="library-panel"
          tabs={[
            { value: "all", label: "All exercises" },
            { value: "favourites", label: favourites.isReady ? `Favourites · ${favourites.exercises.length}` : "Favourites" },
          ]}
          value={query.tab}
          onChange={showTab}
          className="border-b-2 border-track"
        />
        {favourites.saveError && <AlertBanner>{favourites.saveError}</AlertBanner>}

        <div role="tabpanel" id="library-panel">
          {query.tab === "favourites" ? (
            <FavouritesPanel favourites={favourites} onBrowse={() => showTab("all")} />
          ) : (
            <AllExercisesPanel
              query={query}
              updateQuery={updateQuery}
              favourites={favourites}
              onViewFavourites={() => showTab("favourites")}
            />
          )}
        </div>
      </PageContainer>
    </div>
  );
}
