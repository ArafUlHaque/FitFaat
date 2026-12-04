import { NavLink } from "react-router";
import { cn } from "@/utils/cn.js";
import { featureColour } from "./featureColours.js";

// Nav Pill (Figma 55:203): links the pages of one group on the feature header.
// The current page is filled with that page's feature colour, including its sub-pages
// (the Library pill stays selected on /exercises/73).
export default function NavPill({ to, colour = "lime", children }) {
  const { main } = featureColour(colour);
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          "inline-flex shrink-0 items-center rounded-full px-[18px] text-button-s text-primary whitespace-nowrap",
          isActive
            ? cn("chunky-sm border-ink pt-[9px] pb-2.5", main)
            : "border-2 border-field-border bg-canvas py-[9px]",
        )
      }
    >
      {children}
    </NavLink>
  );
}
