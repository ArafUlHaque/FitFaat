import HubTile from "@/components/HubTile.jsx";
import PageContainer from "@/components/PageContainer.jsx";
import PremiumTile from "@/components/PremiumTile.jsx";
import TopBar from "@/components/TopBar.jsx";
import { FEATURE_GROUPS, PREMIUM_PAGE } from "@/app/navigation.js";
import { useAuth } from "@/features/auth/useAuth.js";
import { useApiData } from "@/hooks/useApiData.js";
import { loadLatestMeasurement } from "@/features/measurements/measurementService.js";
import { loadFavourites, loadProgrammes } from "./hubService.js";
import { firstName, formatHubDate, plural } from "./hubSummary.js";
import { CaloriesCard, WeightCard, WorkoutCard } from "./TodayCards.jsx";

/**
 * One line of live summary per tile, only where a merged API gives real data.
 * Tiles without an entry show just their title (HubTile hides an empty summary).
 * While loading or after an error, the tile shows no summary rather than a guess.
 */
function tileSummaries({ programmes, favourites }) {
  const summaries = {};
  if (favourites.data) {
    summaries.library = favourites.data.length > 0 ? plural(favourites.data.length, "favourite") : "Browse and save exercises";
  }
  if (programmes.data) {
    summaries.programmes = programmes.data.length > 0 ? programmes.data[0].name : "No programme yet";
  }
  return summaries;
}

// Home hub (Figma 56:194 populated, 56:378 empty), shown at / to signed-in users.
// It is also the dashboard: each section loads on its own, so one failing API
// doesn't blank the page.
export default function HubPage() {
  const { user, signOut } = useAuth();
  const programmes = useApiData(loadProgrammes, []);
  const favourites = useApiData(loadFavourites, []);
  const latestMeasurement = useApiData(loadLatestMeasurement, []);

  // The Empty screen's welcome, once we know the user has nothing saved yet.
  const isNewUser =
    programmes.data?.length === 0 &&
    favourites.data?.length === 0 &&
    latestMeasurement.data === null;
  const summaries = tileSummaries({ programmes, favourites });

  return (
    <div className="min-h-dvh">
      <title>Home · FitFaat</title>
      <TopBar user={user} onSignOut={signOut} />

      <PageContainer as="main" className="flex flex-col gap-10 pt-10 pb-16">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-h2 text-primary md:text-h1">
            {isNewUser ? `Welcome to FitFaat, ${firstName(user.name)}` : `Hey ${firstName(user.name)}, ready to move?`}
          </h1>
          <p className="text-body-m text-body">{formatHubDate(new Date())}</p>
        </div>

        <section aria-labelledby="hub-today" className="flex flex-col gap-4">
          <h2 id="hub-today" className="text-h2 text-primary">
            Today
          </h2>
          <div className="grid gap-6 lg:grid-cols-3">
            <WorkoutCard programmes={programmes} />
            <CaloriesCard />
            <WeightCard latestMeasurement={latestMeasurement} />
          </div>
        </section>

        {FEATURE_GROUPS.map((group) => (
          <section key={group.key} aria-labelledby={`hub-${group.key}`} className="flex flex-col gap-4">
            <h2 id={`hub-${group.key}`} className="text-h2 text-primary">
              {group.label}
            </h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
              {group.pages.map((page) => (
                <li key={page.key} className="flex">
                  <HubTile
                    to={page.path}
                    colour={page.colour}
                    icon={page.icon}
                    title={page.title}
                    summary={summaries[page.key]}
                    className="flex-1"
                  />
                </li>
              ))}
              {group.key === "progress" && (
                <li className="flex sm:col-span-2">
                  <PremiumTile to={PREMIUM_PAGE.path} className="flex-1">
                    More meal photo estimates and weekly suggestions
                  </PremiumTile>
                </li>
              )}
            </ul>
          </section>
        ))}
      </PageContainer>
    </div>
  );
}
