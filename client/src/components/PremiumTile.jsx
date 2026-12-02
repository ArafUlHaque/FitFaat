import { IconArrowRight, IconDiamond } from "@tabler/icons-react";
import { Link } from "react-router";
import { cn } from "@/utils/cn.js";

// Premium Tile (Figma 55:285): the wide teal tile on the home hub, spanning two columns.
export default function PremiumTile({ to = "/premium", title = "FitFaat Premium", children, className }) {
  return (
    <Link
      to={to}
      className={cn(
        "pressable chunky flex items-center gap-4 rounded-[20px] border-ink bg-teal-pale pt-5 pb-[22px] pl-5 pr-6",
        className,
      )}
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border-2 border-ink bg-teal text-primary">
        <IconDiamond size={24} stroke={2} aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-h3 text-primary">{title}</span>
        {children && <span className="text-body-s text-teal-ink">{children}</span>}
      </span>
      <IconArrowRight size={24} stroke={2} className="shrink-0 text-primary" aria-hidden="true" />
    </Link>
  );
}
