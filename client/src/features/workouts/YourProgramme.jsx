import { IconAdjustments, IconCalendarX, IconPlayerPlay } from "@tabler/icons-react";
import { useState } from "react";
import { Link } from "react-router";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import Select from "@/components/Select.jsx";
import { pathOf } from "@/app/navigation.js";
import { DayExercises, ProgrammeWeek } from "@/features/programmes/ProgrammeParts.jsx";
import { dayName, firstDayToShow, makeCurrent } from "@/features/programmes/programmeFormat.js";
import { missedBanner } from "@/features/programmes/adjustmentFormat.js";
import { activateProgramme, listMissed } from "@/features/programmes/programmeService.js";
import { useApiData } from "@/hooks/useApiData.js";
import { todayISO, weekdayKey } from "./workoutFormat.js";

/**
 * "Your programme" on Workouts: the current programme's week, any day's exercises, and
 * Start for that day. A missed day can be done later: it is logged with today's date.
 * With more than one saved programme, a dropdown switches the current one (the same
 * as "Use in Workouts" on the Programmes pages), so the Today card and hub follow it.
 * A purple banner points out a session missed in the last 7 days, with a link to
 * Adjust it (4.8).
 *
 *   programmes = the useApiData result for the saved programmes, current first
 *   starter    = useStartWorkout() from WorkoutsPage
 */
export default function YourProgramme({ programmes, starter }) {
  const programme = programmes.data[0];
  const [switching, setSwitching] = useState(false);
  const [switchError, setSwitchError] = useState(null);

  async function switchTo(id) {
    setSwitching(true);
    setSwitchError(null);
    try {
      const current = await activateProgramme(id);
      programmes.setData((list) => makeCurrent(list, current));
    } catch (error) {
      setSwitchError(error.message);
    } finally {
      setSwitching(false);
    }
  }

  return (
    <section aria-labelledby="your-programme" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="your-programme" className="text-h3 text-primary">
            Your programme
          </h2>
          <p className="text-body-m text-body">
            <Link to={`${pathOf("programmes")}/${programme.id}`} className="text-primary underline underline-offset-2">
              {programme.name}
            </Link>
            . Pick any day to see it or start it.
          </p>
        </div>
        {programmes.data.length > 1 && (
          <Select
            label="Programme"
            value={programme.id}
            disabled={switching}
            onChange={(event) => switchTo(event.target.value)}
            options={programmes.data.map((p) => ({ value: p.id, label: p.name }))}
            className="w-[min(300px,100%)]"
          />
        )}
      </div>

      {switchError && <AlertBanner>{switchError}</AlertBanner>}

      <MissedBanner key={`missed-${programme.id}`} programme={programme} />

      {/* key: a different programme starts again on its own first day */}
      <ProgrammeDays key={programme.id} programme={programme} starter={starter} />
    </section>
  );
}

function ProgrammeDays({ programme, starter }) {
  const today = weekdayKey();
  const [selected, setSelected] = useState(() => firstDayToShow(programme.schedule, today));
  const day = programme.schedule.find((d) => d.weekday === selected) ?? programme.schedule[0];
  const isToday = day.weekday === today;
  const starting = starter.starting === `day:${day.weekday}`;

  return (
    <>
      <ProgrammeWeek schedule={programme.schedule} selected={day.weekday} onSelect={setSelected} today={today} />
      <DayExercises
        day={day}
        sessionMinutes={programme.answers?.sessionMinutes}
        action={
          <Button
            size="s"
            icon={IconPlayerPlay}
            disabled={Boolean(starter.starting)}
            onClick={() => starter.start(`day:${day.weekday}`, { programmeId: programme.id, weekday: day.weekday })}
          >
            {starting ? "Starting…" : `Start ${day.title}`}
          </Button>
        }
      />
      {!isToday && (
        <p className="text-caption text-body">
          This is {dayName(day.weekday)}'s session. If you start it now, it's logged as today's workout.
        </p>
      )}
    </>
  );
}

// Dismissed banners stay hidden for the rest of the browser session.
const DISMISSED_KEY = "fitfaat.missedDismissed";

function readDismissed() {
  try {
    return JSON.parse(sessionStorage.getItem(DISMISSED_KEY)) ?? [];
  } catch {
    return [];
  }
}

// "You missed Pull on Wed 9 Dec" with Adjust programme and Not now. Shows nothing while
// loading, if nothing was missed, or if the request fails (it's only a hint).
function MissedBanner({ programme }) {
  const missed = useApiData((signal) => listMissed(programme.id, todayISO(), signal), [programme.id]);
  const [dismissed, setDismissed] = useState(readDismissed);
  const banner = missedBanner(missed.data ?? undefined);
  if (!banner) return null;
  const key = `${programme.id}:${banner.date}`;
  if (dismissed.includes(key)) return null;

  function dismiss() {
    const next = [...dismissed, key];
    setDismissed(next);
    sessionStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
  }

  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[14px] border-2 border-purple-ink bg-purple-pale px-[18px] py-3.5"
    >
      <IconCalendarX size={22} stroke={2} aria-hidden="true" className="shrink-0 text-purple-ink" />
      <div className="min-w-0 flex-1">
        <p className="text-label text-primary">{banner.title}</p>
        <p className="text-body-s text-body">{banner.detail}</p>
      </div>
      <Button size="s" variant="secondary" onClick={dismiss}>
        Not now
      </Button>
      <Button
        size="s"
        icon={IconAdjustments}
        to={`${pathOf("programmes")}/${programme.id}/adjust?kind=missed&weekday=${banner.weekday}`}
      >
        Adjust programme
      </Button>
    </div>
  );
}
