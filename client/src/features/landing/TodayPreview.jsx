import { IconDumbbell, IconTrendingDown } from "@tabler/icons-react";
import Pill from "@/components/Pill.jsx";
import { cn } from "@/utils/cn.js";

const MACROS = [
  { label: "Protein", value: "96 g", fill: "bg-protein", width: "w-[70%]" },
  { label: "Carbs", value: "210 g", fill: "bg-carbs", width: "w-[80%]" },
  { label: "Fat", value: "52 g", fill: "bg-fat", width: "w-[55%]" },
];

function Bar({ fill, width, className }) {
  return (
    <span className={cn("block overflow-hidden rounded-full bg-track", className)}>
      <span className={cn("block h-full rounded-full", fill, width)} />
    </span>
  );
}

/**
 * The "Today" card on the landing hero (Figma 30:566): a picture of what the hub shows.
 * Every number here is sample content, so the card keeps its "Example" pill
 * (DESIGN.md → Screen Rules). Nothing in it is interactive.
 */
export default function TodayPreview({ className }) {
  return (
    <figure
      aria-label="Example of the FitFaat home page"
      className={cn("chunky flex flex-col gap-4 rounded-[24px] border-ink bg-canvas p-[22px] sm:p-[30px]", className)}
    >
      <div className="flex items-center justify-between">
        <p className="text-h3 text-primary">Today</p>
        <Pill colour="lime">Example</Pill>
      </div>

      <div className="flex items-center gap-3 rounded-2xl bg-orange-pale p-3.5">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-orange text-primary">
          <IconDumbbell size={22} stroke={2} aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-title text-primary">Push day</span>
          <span className="text-caption text-orange-ink">5 exercises · 45 min</span>
        </span>
        {/* Looks like the hub's Start button, but this is only a picture of it. */}
        <span className="chunky-sm rounded-xl border-ink bg-canvas px-4 pt-[9px] pb-2.5 text-button-s" aria-hidden="true">
          Start
        </span>
      </div>

      <div className="flex flex-col gap-2">
        <p className="flex justify-between text-label text-primary">
          <span>Calories</span>
          <span>1,640 / 2,200 kcal</span>
        </p>
        <span className="block h-4 overflow-hidden rounded-full border-2 border-ink bg-track">
          <span className="block h-full w-3/4 bg-lime" />
        </span>
      </div>

      <dl className="grid grid-cols-3 gap-4">
        {MACROS.map((macro) => (
          <div key={macro.label} className="flex flex-col gap-1.5">
            <div className="flex justify-between text-caption">
              <dt className="text-body">{macro.label}</dt>
              <dd className="text-primary">{macro.value}</dd>
            </div>
            <Bar fill={macro.fill} width={macro.width} className="h-2" />
          </div>
        ))}
      </dl>

      <div className="flex items-center gap-3 rounded-2xl bg-purple-pale p-3.5">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-purple text-white">
          <IconTrendingDown size={22} stroke={2} aria-hidden="true" />
        </span>
        <span className="flex flex-col">
          <span className="text-title text-primary">Body weight</span>
          <span className="text-caption text-purple-ink">68.4 kg · down 0.6 kg this month</span>
        </span>
      </div>
    </figure>
  );
}
