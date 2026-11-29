"use client";

import { Toaster as SonnerToaster } from "sonner";
import { useTheme } from "@/lib/hooks/use-theme";

export function Toaster() {
  const { theme } = useTheme();
  return (
    <SonnerToaster
      theme={theme}
      // En haut au centre : sur mobile, le bas de l'écran est occupé par la barre de navigation.
      position="top-center"
      richColors
      closeButton
      toastOptions={{
        style: {
          background: "var(--color-surface)",
          border: "1px solid var(--color-line)",
          color: "var(--color-ink)",
          boxShadow: "var(--shadow-pop)",
        },
      }}
    />
  );
}
