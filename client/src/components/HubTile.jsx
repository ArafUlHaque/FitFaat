import { Link } from "react-router";
import { cn } from "@/utils/cn.js";
import { featureColour } from "./featureColours.js";

/**
 * Hub Tile (Figma 55:281): a feature on the home hub.
 * `summary` must come from the user's real records; leave it out when there is no data yet.
 */
export default function HubTile({ to, colour = "neutral", icon: Icon, title, summary, className }) {
  const { main, pale, ink } = featureColour(colour);
  return (
    <Link
      to={to}
      className={cn(
        "pressable chunky flex flex-col items-start gap-3.5 rounded-[20px] border-ink px-5 pt-5 pb-[22px]",
        pale,
        className,
      )}
    >
      <span
        className={cn(
          "flex size-11 shrink-0 items-center justify-center rounded-xl border-2 border-ink text-primary",
          main,
        )}
      >
        {Icon && <Icon size={24} stroke={2} aria-hidden="true" />}
      </span>
      <span className="flex w-full flex-col gap-1">
        <span className="text-h3 text-primary">{title}</span>
        {summary && <span className={cn("text-body-s", ink)}>{summary}</span>}
      </span>
    </Link>
  );
}
