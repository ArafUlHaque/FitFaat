import { IconDiamond } from "@tabler/icons-react";
import { Link } from "react-router";
import Avatar from "./Avatar.jsx";
import Button from "./Button.jsx";
import Logo from "./Logo.jsx";
import PageContainer from "./PageContainer.jsx";

// Top Bar (Figma 55:334): top of the home hub, with the logo, Go premium and the profile avatar.
export default function TopBar({ userName, onAvatarClick }) {
  return (
    <header className="border-b-2 border-ink bg-canvas">
      <PageContainer className="flex items-center gap-4 pt-4 pb-[18px]">
        <Link to="/" aria-label="FitFaat home" className="rounded-xl">
          <Logo />
        </Link>
        <div className="flex-1" />
        {/* Phones show only the diamond; the label stays available to screen readers. */}
        <Button to="/premium" variant="premium" size="nav" icon={IconDiamond} className="max-sm:px-3">
          <span className="max-sm:sr-only">Go premium</span>
        </Button>
        <Avatar name={userName} onClick={onAvatarClick} />
      </PageContainer>
    </header>
  );
}
