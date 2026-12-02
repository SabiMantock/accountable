import { Moon, Sun } from "lucide-react";
import { useState } from "react";
import { readMode, setMode, type Mode } from "../lib/mode";
import { IconButton } from "./Button";

/**
 * The switch between light and dark mode in the top bar (MODE-1): a moon in light mode and
 * a sun in dark mode. It stays the same button, so focus stays on it after a click.
 */
export function ModeToggle() {
  const [mode, setCurrent] = useState<Mode>(readMode);
  const next: Mode = mode === "dark" ? "light" : "dark";

  return (
    <IconButton
      label={`Switch to ${next} mode`}
      icon={mode === "dark" ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
      onClick={() => {
        setMode(next);
        setCurrent(next);
      }}
    />
  );
}
