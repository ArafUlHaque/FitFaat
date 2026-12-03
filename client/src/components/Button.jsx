import { Link } from "react-router";
import { cn } from "@/utils/cn.js";

// Playful Button (Figma 29:154), plus the Back Button (55:192) and Premium Button (55:187)
// from the App shell kit, which are the same chunky button with an icon.
// Use one primary button per view.
const VARIANTS = {
  primary: "bg-lime text-primary",
  secondary: "bg-canvas text-primary",
  dark: "bg-ink text-white", // for use on lime or pale panels
  premium: "bg-teal text-primary", // teal is reserved for premium
};

// M is 56px tall, S is 44px, and "nav" (the Back and Premium buttons) is 52px.
// The bottom padding is larger than the top, like Figma, so the label sits centred
// above the thick bottom border.
const SIZES = {
  m: "gap-2 px-6 pt-3.5 pb-4 text-button-m",
  s: "gap-1.5 px-4 pt-[9px] pb-[11px] text-button-s",
  nav: "pt-3 pb-3.5 pr-[18px] text-button-s",
};

/**
 * Renders a <button>, a router <Link> when `to` is given, or a plain <a> when `href` is
 * given (for jumping to a section of the same page, which router links don't scroll to).
 *
 *   <Button onClick={save}>Save</Button>
 *   <Button to="/signup" variant="secondary" size="s">Sign up</Button>
 *   <Button to="/" variant="secondary" size="nav" icon={IconArrowLeft}>Home</Button>
 *   <Button href="#how-it-works" variant="secondary">See how it works</Button>
 */
export default function Button({
  variant = "primary",
  size = "m",
  to,
  href,
  icon: Icon,
  type = "button",
  className,
  children,
  ...props
}) {
  const classes = cn(
    "pressable chunky inline-flex shrink-0 items-center justify-center rounded-[14px] border-ink whitespace-nowrap",
    "disabled:cursor-not-allowed disabled:opacity-50",
    VARIANTS[variant],
    SIZES[size],
    // The Premium and Back buttons differ by 2px on the left, as in Figma.
    size === "nav" && (variant === "premium" ? "gap-2 pl-4" : "gap-1.5 pl-3.5"),
    className,
  );
  const content = (
    <>
      {Icon && <Icon size={size === "s" ? 18 : 20} stroke={2} aria-hidden="true" />}
      {children}
    </>
  );

  if (to) {
    return (
      <Link to={to} className={classes} {...props}>
        {content}
      </Link>
    );
  }
  if (href) {
    return (
      <a href={href} className={classes} {...props}>
        {content}
      </a>
    );
  }
  return (
    <button type={type} className={classes} {...props}>
      {content}
    </button>
  );
}
