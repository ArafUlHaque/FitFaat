import { useState } from "react";
import {
  IconArrowLeft,
  IconBarbell,
  IconBook,
  IconCalendarMonth,
  IconChartLine,
  IconChefHat,
  IconDiamond,
  IconHeart,
  IconNotebook,
  IconRefresh,
  IconRun,
  IconScale,
  IconSparkles,
  IconTrendingDown,
  IconWalk,
} from "@tabler/icons-react";
import AlertBanner from "@/components/AlertBanner.jsx";
import Avatar from "@/components/Avatar.jsx";
import Button from "@/components/Button.jsx";
import ChoiceChip from "@/components/ChoiceChip.jsx";
import DayToggle from "@/components/DayToggle.jsx";
import EmptyState from "@/components/EmptyState.jsx";
import ExerciseCard from "@/components/ExerciseCard.jsx";
import FeatureHeader from "@/components/FeatureHeader.jsx";
import FeatureTile from "@/components/FeatureTile.jsx";
import FilterChip from "@/components/FilterChip.jsx";
import GoalOption from "@/components/GoalOption.jsx";
import HeartToggle from "@/components/HeartToggle.jsx";
import HubTile from "@/components/HubTile.jsx";
import Input from "@/components/Input.jsx";
import Logo from "@/components/Logo.jsx";
import NavPill from "@/components/NavPill.jsx";
import PageContainer from "@/components/PageContainer.jsx";
import Pill from "@/components/Pill.jsx";
import PremiumTile from "@/components/PremiumTile.jsx";
import Select from "@/components/Select.jsx";
import Skeleton from "@/components/Skeleton.jsx";
import StepProgress from "@/components/StepProgress.jsx";
import Tabs from "@/components/Tabs.jsx";
import TopBar from "@/components/TopBar.jsx";
import { useApiData } from "@/hooks/useApiData.js";
import { apiRequest } from "@/services/api.js";

// Development-only gallery of the shared components, for checking them against
// the Figma kits (Style Guide page). Everything here is sample content, not user data.

const DAYS = [
  ["mon", "M", "Monday"],
  ["tue", "T", "Tuesday"],
  ["wed", "W", "Wednesday"],
  ["thu", "T", "Thursday"],
  ["fri", "F", "Friday"],
  ["sat", "S", "Saturday"],
  ["sun", "S", "Sunday"],
];

// Shown in the account menus at the top of this page. Signing out does nothing here.
const SAMPLE_USER = { name: "Sample User", email: "sample.user@example.com" };

const TILE_COLOURS = ["lime", "orange", "purple", "blue", "yellow", "pink"];

function Section({ title, children }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-label text-body">{title}</h2>
      {children}
    </section>
  );
}

function ServerStatus() {
  const { data, error, isLoading, reload } = useApiData((signal) => apiRequest("/health", { signal }), []);

  if (isLoading) return <Pill colour="neutral">Checking the server…</Pill>;
  if (error) {
    return (
      <AlertBanner
        action={
          <Button variant="secondary" size="s" icon={IconRefresh} onClick={reload}>
            Try again
          </Button>
        }
      >
        {error.message}
      </AlertBanner>
    );
  }
  return (
    <Pill colour={data.database === "connected" ? "lime" : "orange"}>
      Server {data.status} · database {data.database}
    </Pill>
  );
}

export default function KitPage() {
  const [email, setEmail] = useState("");
  const [goal, setGoal] = useState("muscle");
  const [equipment, setEquipment] = useState(["dumbbells"]);
  const [days, setDays] = useState(["mon", "wed", "fri"]);
  const [step, setStep] = useState(2);
  const [view, setView] = useState("all");
  const [filters, setFilters] = useState(["Chest", "Barbell"]);
  const [saved, setSaved] = useState(true);

  const toggle = (list, setList, value) =>
    setList(list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);

  return (
    <div className="flex min-h-dvh flex-col gap-12 pb-24">
      <TopBar user={SAMPLE_USER} />
      <FeatureHeader
        group="Training"
        page="Exercise library"
        user={SAMPLE_USER}
        pages={[
          { label: "Library", to: "/kit", colour: "lime" },
          { label: "Workouts", to: "/workouts", colour: "orange" },
          { label: "Programmes", to: "/programmes", colour: "purple" },
          { label: "Activity", to: "/activity", colour: "neutral" },
        ]}
      />

      <PageContainer as="main" className="flex flex-col gap-12">
        <div className="flex flex-col gap-2">
          <h1 className="text-h1">Component kit</h1>
          <p className="text-body-m text-body">
            Shared components from the Figma Playful, App shell and Exercise library kits. Sample content only.
          </p>
        </div>

        <Section title="API connection">
          <div>
            <ServerStatus />
          </div>
        </Section>

        <Section title="Playful Button">
          <div className="flex flex-wrap items-center gap-4">
            <Button>Button</Button>
            <Button size="s">Button</Button>
            <Button variant="secondary">Button</Button>
            <Button variant="secondary" size="s">
              Button
            </Button>
            <Button variant="dark">Button</Button>
            <Button variant="dark" size="s">
              Button
            </Button>
            <Button disabled>Disabled</Button>
          </div>
        </Section>

        <Section title="Playful Input">
          <div className="grid gap-6 md:grid-cols-3">
            <Input
              label="Email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <Input label="Name" placeholder="Your name" helper="Shown on your profile." />
            <Input label="Password" type="password" defaultValue="short" error="Password must be at least 8 characters" />
          </div>
        </Section>

        <Section title="Feature Tile">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {TILE_COLOURS.map((colour) => (
              <FeatureTile key={colour} colour={colour} icon={IconBarbell} title="Feature title">
                Short description of what this feature does for you.
              </FeatureTile>
            ))}
          </div>
        </Section>

        <Section title="Goal Option, Choice Chip, Day Toggle">
          <div className="flex flex-wrap items-start gap-12">
            <div role="group" aria-label="Goal" className="flex gap-4">
              <GoalOption
                className="w-[168px]"
                icon={IconBarbell}
                selected={goal === "muscle"}
                onClick={() => setGoal("muscle")}
              >
                Build muscle
              </GoalOption>
              <GoalOption
                className="w-[168px]"
                icon={IconTrendingDown}
                selected={goal === "fat"}
                onClick={() => setGoal("fat")}
              >
                Lose fat
              </GoalOption>
            </div>
            <div role="group" aria-label="Equipment" className="flex flex-wrap gap-3">
              {["dumbbells", "barbell", "bodyweight"].map((item) => (
                <ChoiceChip
                  key={item}
                  selected={equipment.includes(item)}
                  onClick={() => toggle(equipment, setEquipment, item)}
                >
                  {item[0].toUpperCase() + item.slice(1)}
                </ChoiceChip>
              ))}
            </div>
            <div role="group" aria-label="Training days" className="flex flex-wrap gap-2">
              {DAYS.map(([value, short, name]) => (
                <DayToggle
                  key={value}
                  dayName={name}
                  selected={days.includes(value)}
                  onClick={() => toggle(days, setDays, value)}
                >
                  {short}
                </DayToggle>
              ))}
            </div>
          </div>
        </Section>

        <Section title="Step Header (lime) and Quiz Progress (purple)">
          <div className="flex max-w-md flex-col gap-6">
            <StepProgress
              step={step}
              total={3}
              onBack={step > 1 ? () => setStep(step - 1) : undefined}
            />
            <StepProgress step={3} total={5} tone="purple" onBack={() => {}} />
            <div className="flex gap-3">
              <Button size="s" variant="secondary" onClick={() => setStep(Math.max(1, step - 1))}>
                Back
              </Button>
              <Button size="s" onClick={() => setStep(Math.min(3, step + 1))}>
                Next
              </Button>
            </div>
          </div>
        </Section>

        <Section title="Pill and Logo">
          <div className="flex flex-wrap items-center gap-4">
            <Pill icon={IconSparkles}>Pill label</Pill>
            <Pill colour="orange" icon={IconSparkles}>
              Pill label
            </Pill>
            <Pill colour="lime" icon={IconSparkles}>
              Pill label
            </Pill>
            <Pill colour="teal">Premium</Pill>
            <Logo />
            <span className="rounded-xl bg-ink p-3">
              <Logo theme="dark" />
            </span>
          </div>
        </Section>

        <Section title="Premium and Back buttons (Button size nav), Avatar, Nav Pill">
          <div className="flex flex-wrap items-center gap-8">
            <Button to="/premium" variant="premium" size="nav" icon={IconDiamond}>
              Go premium
            </Button>
            <Button to="/" variant="secondary" size="nav" icon={IconArrowLeft}>
              Home
            </Button>
            <Avatar name="Sample User" />
            <div className="flex gap-2">
              <NavPill to="/library-example">Library</NavPill>
              <NavPill to="/kit">Library</NavPill>
            </div>
          </div>
        </Section>

        <Section title="Hub Tile and Premium Tile">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <HubTile to="/exercises" colour="lime" icon={IconBook} title="Exercise library" summary="12 favourites" />
            <HubTile to="/workouts" colour="orange" icon={IconRun} title="Workouts" summary="3 this week" />
            <HubTile to="/programmes" colour="purple" icon={IconCalendarMonth} title="Programmes" />
            <HubTile to="/food-diary" colour="blue" icon={IconNotebook} title="Food diary" summary="1,420 kcal today" />
            <HubTile to="/recipes" colour="yellow" icon={IconChefHat} title="Recipes" summary="4 saved" />
            <HubTile to="/measurements" colour="pink" icon={IconScale} title="Measurements" summary="78.4 kg" />
            <HubTile to="/activity" colour="neutral" icon={IconWalk} title="Activity" />
            <HubTile to="/weekly-review" colour="neutral" icon={IconChartLine} title="Weekly review" />
            <PremiumTile className="sm:col-span-2">More meal photo estimates and weekly suggestions</PremiumTile>
          </div>
        </Section>

        <Section title="Tab and Filter Chip">
          <div className="flex flex-wrap items-center gap-12">
            <Tabs
              label="Exercise views"
              panelId="kit-tab-panel"
              tabs={[
                { value: "all", label: "All exercises" },
                { value: "favourites", label: "Favourites" },
              ]}
              value={view}
              onChange={setView}
            />
            <div className="flex flex-wrap gap-2">
              {filters.map((filter) => (
                <FilterChip key={filter} onRemove={() => setFilters(filters.filter((item) => item !== filter))}>
                  {filter}
                </FilterChip>
              ))}
              {filters.length === 0 && (
                <Button size="s" variant="secondary" onClick={() => setFilters(["Chest", "Barbell"])}>
                  Reset filters
                </Button>
              )}
            </div>
          </div>
          <div role="tabpanel" id="kit-tab-panel" className="text-body-s text-body">
            Showing the “{view === "all" ? "All exercises" : "Favourites"}” view.
          </div>
        </Section>

        <Section title="Alert Banner">
          <AlertBanner
            action={
              <Button variant="secondary" size="s" icon={IconRefresh}>
                Try again
              </Button>
            }
          >
            Exercise data isn't loading right now.
          </AlertBanner>
        </Section>

        <Section title="Heart Toggle, Exercise Card, Select">
          <div className="grid items-start gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <ExerciseCard
              exercise={{ name: "Bench press", muscles: ["Chest"], equipment: ["Barbell", "Bench"] }}
              to="/kit"
              saved={saved}
              onToggleSaved={() => setSaved(!saved)}
            />
            <div className="flex gap-3">
              <HeartToggle saved={false} label="Not saved" />
              <HeartToggle saved label="Saved" />
            </div>
            <Select label="Muscle group" options={[{ value: "", label: "Any" }, { value: "4", label: "Chest" }]} />
          </div>
        </Section>

        <Section title="Empty State">
          <EmptyState
            icon={IconHeart}
            title="Save your go-to exercises"
            actions={<Button size="s">Browse exercises</Button>}
          >
            Tap the heart on any exercise and it shows up here, ready for your next workout.
          </EmptyState>
        </Section>

        <Section title="Skeleton (loading)">
          <div className="grid gap-6 sm:grid-cols-3">
            <Skeleton className="h-40" />
            <Skeleton className="h-40" />
            <Skeleton className="h-40" />
          </div>
        </Section>
      </PageContainer>
    </div>
  );
}
