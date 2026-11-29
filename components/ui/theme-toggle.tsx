"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/lib/hooks/use-theme";
import { cn } from "@/lib/utils";

export function ThemeToggle({ className, withLabel = false }: { className?: string; withLabel?: boolean }) {
  const { theme, toggle } = useTheme();
  const isDark = theme === "dark";
  const label = isDark ? "Passer en thème clair" : "Passer en thème sombre";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex items-center gap-2.5 rounded-xl text-ink-3 hover:text-ink hover:bg-bg-elev-2",
        withLabel ? "h-10 px-3 text-[13px] font-medium w-full" : "h-10 w-10 justify-center",
        className
      )}
    >
      {isDark ? <Sun className="h-[18px] w-[18px] shrink-0" /> : <Moon className="h-[18px] w-[18px] shrink-0" />}
      {withLabel && <span>{isDark ? "Thème clair" : "Thème sombre"}</span>}
    </button>
  );
}
