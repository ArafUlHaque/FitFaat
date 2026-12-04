import { useEffect, useId, useRef, useState } from "react";
import { IconLogout } from "@tabler/icons-react";
import Avatar from "./Avatar.jsx";

/**
 * The Avatar button and the menu it opens: the signed-in name and email, and Sign out.
 * Not in Figma yet (add it to the App shell kit).
 *
 *   <AccountMenu user={user} onSignOut={signOut} />
 *
 * Keyboard: Enter, Space or ↓ on the avatar opens the menu and focuses the first item;
 * ↑/↓, Home and End move between items; Escape closes it and returns focus to the avatar;
 * Tab or a click outside closes it.
 */
export default function AccountMenu({ user, onSignOut }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const wrapper = useRef(null);
  const button = useRef(null);
  const menu = useRef(null);

  const items = () => [...(menu.current?.querySelectorAll('[role="menuitem"]') ?? [])];

  // Focus the first item when the menu opens.
  useEffect(() => {
    if (open) items()[0]?.focus();
  }, [open]);

  // A click or tap anywhere outside closes the menu.
  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event) {
      if (!wrapper.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  function close({ returnFocus }) {
    setOpen(false);
    if (returnFocus) button.current?.focus();
  }

  function handleMenuKeyDown(event) {
    const list = items();
    const index = list.indexOf(document.activeElement);
    const moves = {
      ArrowDown: (index + 1) % list.length,
      ArrowUp: (index - 1 + list.length) % list.length,
      Home: 0,
      End: list.length - 1,
    };
    if (event.key in moves) {
      event.preventDefault();
      list[moves[event.key]]?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      close({ returnFocus: true });
    } else if (event.key === "Tab") {
      close({ returnFocus: false });
    }
  }

  return (
    <div ref={wrapper} className="relative">
      <Avatar
        ref={button}
        name={user?.name}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((isOpen) => !isOpen)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
          }
        }}
      />
      {open && (
        <div
          ref={menu}
          id={menuId}
          role="menu"
          aria-label="Account"
          onKeyDown={handleMenuKeyDown}
          className="chunky absolute top-full right-0 z-20 mt-2 flex w-64 flex-col rounded-2xl border-ink bg-canvas p-2"
        >
          <div className="flex flex-col px-3 pt-2 pb-3" role="none">
            <span className="truncate text-title text-primary">{user?.name}</span>
            <span className="truncate text-caption text-body">{user?.email}</span>
          </div>
          <div className="mx-1 mb-1 border-t-2 border-track" role="none" />
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            onClick={() => {
              setOpen(false);
              onSignOut?.();
            }}
            className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-label text-primary hover:bg-track focus-visible:bg-track"
          >
            <IconLogout size={20} stroke={2} aria-hidden="true" />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
