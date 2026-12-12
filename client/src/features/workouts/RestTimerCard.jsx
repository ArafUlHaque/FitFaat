import { IconChevronDown } from "@tabler/icons-react";
import { useState } from "react";
import Button from "@/components/Button.jsx";
import { cn } from "@/utils/cn.js";
import { useNow, useRestChoices } from "./useWorkoutSession.js";
import {
  formatClock,
  formatRest,
  latestTickedSet,
  nextSetLabel,
  restOptions,
  restSecondsFor,
  restSecondsLeft,
} from "./workoutFormat.js";

const SIZE = 156;
const STROKE = 14;
const RADIUS = (SIZE - STROKE) / 2 - 4;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

// The ring: a full track, and an orange arc for the rest still left (0 to 1).
function Ring({ fraction, resting, children }) {
  return (
    <div className="relative flex size-[156px] items-center justify-center">
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx={SIZE / 2} cy={SIZE / 2} r={SIZE / 2 - 1} className="fill-canvas stroke-ink" strokeWidth="2" />
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          strokeWidth={STROKE}
          className={resting ? "stroke-canvas" : "stroke-track"}
        />
        {resting && (
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            strokeWidth={STROKE}
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
            className="stroke-orange"
          />
        )}
      </svg>
      <span className={cn("relative text-display-m tabular-nums", resting ? "text-primary" : "text-muted")}>{children}</span>
    </div>
  );
}

// "Rest between sets": the rest length for the selected exercise, remembered per exercise.
function RestPicker({ exercise, seconds, onChoose }) {
  return (
    <label className="flex w-full flex-col gap-1.5 text-left">
      <span className="text-caption text-body">Rest between sets</span>
      <span className="relative">
        <select
          value={seconds}
          onChange={(event) => onChoose(exercise.exerciseId, Number(event.target.value))}
          aria-label={`Rest between sets of ${exercise.name}`}
          className="h-11 w-full appearance-none rounded-[12px] border-2 border-field-border bg-canvas pr-9 pl-3 text-label text-primary focus-visible:border-purple-ink focus-visible:outline-none"
        >
          {restOptions(seconds).map((option) => (
            <option key={option} value={option}>
              {formatRest(option)}
            </option>
          ))}
        </select>
        <IconChevronDown
          size={18}
          stroke={2}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-body"
        />
      </span>
    </label>
  );
}

/**
 * Rest Timer Card (Figma 232:256): Resting while a rest is running, Idle otherwise.
 * The rest starts from the time the server saved for the last ticked set (completedAt),
 * so it keeps counting after a refresh. Its length is the one the user picked for that
 * exercise; before any pick, the programme's planned rest, or 90 s.
 * −15 s, +15 s and Skip change only the rest that's running.
 */
export default function RestTimerCard({ exercises, current }) {
  const now = useNow(250);
  const [choices, choose] = useRestChoices();
  const latest = latestTickedSet(exercises, choices);
  // Adjustments belong to one rest: a newly ticked set starts a fresh one.
  const [tweak, setTweak] = useState({ key: null, adjust: 0, skipped: false });
  const { adjust, skipped } = tweak.key === latest?.completedAt ? tweak : { adjust: 0, skipped: false };

  const left = latest ? restSecondsLeft(latest, adjust, now) : 0;
  const resting = Boolean(latest) && !skipped && left > 0;
  const total = latest ? latest.restSeconds + adjust : 1;
  const change = (changes) => setTweak({ key: latest.completedAt, adjust, skipped, ...changes });

  const restingFor = exercises.find((e) => e.id === latest?.exerciseId) ?? current;

  return (
    <section
      aria-label="Rest timer"
      className={cn(
        "chunky flex flex-col items-center gap-3 rounded-[20px] border-ink p-6 text-center",
        resting ? "bg-orange-pale" : "bg-canvas",
      )}
    >
      {resting ? (
        <>
          <Ring fraction={Math.min(1, left / total)} resting>
            {formatClock(Math.ceil(left))}
          </Ring>
          <p className="text-label text-orange-ink">Rest</p>
          <p className="text-body-s text-body">{nextSetLabel(exercises, restingFor?.id)}</p>
          <div className="flex gap-2">
            <Button variant="secondary" size="s" onClick={() => change({ adjust: adjust - 15 })} aria-label="15 seconds less rest">
              −15 s
            </Button>
            <Button variant="secondary" size="s" onClick={() => change({ adjust: adjust + 15 })} aria-label="15 seconds more rest">
              +15 s
            </Button>
          </div>
          <Button variant="secondary" size="s" onClick={() => change({ skipped: true })}>
            Skip rest
          </Button>
        </>
      ) : (
        <>
          <Ring fraction={0} resting={false}>
            {current ? formatClock(restSecondsFor(current, choices)) : "–:––"}
          </Ring>
          <p className="text-label text-primary">Rest timer</p>
          <p className="text-body-s text-body">Starts when you tick a set</p>
          {current && <RestPicker exercise={current} seconds={restSecondsFor(current, choices)} onChoose={choose} />}
        </>
      )}
    </section>
  );
}
