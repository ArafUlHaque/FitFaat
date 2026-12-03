import { useEffect, useId, useRef, useState } from "react";
import { IconMenu2, IconX } from "@tabler/icons-react";
import { Link } from "react-router";
import Button from "@/components/Button.jsx";
import Logo from "@/components/Logo.jsx";
import PageContainer from "@/components/PageContainer.jsx";

// Links to sections further down the landing page.
const SECTION_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How it works" },
];

// Landing nav (Figma 30:525, mobile 30:752). On phones the section links and "Log in"
// move into a menu that opens below the bar.
export default function LandingNav() {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const menuButton = useRef(null);

  // Escape closes the menu and puts focus back on its button.
  useEffect(() => {
    if (!menuOpen) return;
    function handleKey(event) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  return (
    <header>
      <PageContainer className="flex h-[76px] items-center gap-4 lg:h-[92px]">
        <Link to="/" aria-label="FitFaat home" className="rounded-xl">
          <Logo />
        </Link>

        <nav aria-label="Page sections" className="flex flex-1 justify-center gap-9 max-lg:hidden">
          {SECTION_LINKS.map((link) => (
            <a key={link.href} href={link.href} className="rounded text-label text-body hover:text-primary">
              {link.label}
            </a>
          ))}
        </nav>
        <div className="flex-1 lg:hidden" />

        <Link to="/login" className="rounded text-label text-primary max-lg:hidden">
          Log in
        </Link>
        <Button to="/signup" size="s">
          <span className="lg:hidden">Sign up</span>
          <span className="max-lg:hidden">Sign up free</span>
        </Button>
        <button
          ref={menuButton}
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-controls={menuId}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          className="-mr-2.5 flex size-11 items-center justify-center rounded-xl text-primary lg:hidden"
        >
          {menuOpen ? <IconX size={24} stroke={2} aria-hidden="true" /> : <IconMenu2 size={24} stroke={2} aria-hidden="true" />}
        </button>
      </PageContainer>

      {menuOpen && (
        <nav id={menuId} aria-label="Menu" className="border-y-2 border-ink bg-canvas lg:hidden">
          <ul className="flex flex-col px-5 py-2">
            {SECTION_LINKS.map((link) => (
              <li key={link.href}>
                <a href={link.href} onClick={closeMenu} className="flex min-h-12 items-center rounded text-title">
                  {link.label}
                </a>
              </li>
            ))}
            <li>
              <Link to="/login" onClick={closeMenu} className="flex min-h-12 items-center rounded text-title">
                Log in
              </Link>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
