import { useState } from "react";
import { IconEye, IconEyeOff } from "@tabler/icons-react";
import Input from "@/components/Input.jsx";

// A Playful Input for passwords, with a button that shows or hides what was typed.
export default function PasswordInput(props) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? IconEyeOff : IconEye;

  return (
    <Input
      {...props}
      type={visible ? "text" : "password"}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((shown) => !shown)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="-my-2 -mr-2 flex size-10 shrink-0 items-center justify-center rounded-lg text-body"
        >
          <Icon size={22} stroke={2} aria-hidden="true" />
        </button>
      }
    />
  );
}
