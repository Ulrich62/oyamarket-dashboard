"use client";

import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";
import { forwardRef } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-accent hover:bg-accent-hover text-accent-ink shadow-card disabled:opacity-50",
  secondary:
    "bg-bg-elev hover:bg-bg-elev-2 text-ink border border-line shadow-card disabled:opacity-50",
  ghost:
    "hover:bg-bg-elev-2 text-ink-2 hover:text-ink disabled:opacity-50",
  danger:
    "bg-red-500/10 hover:bg-red-500/15 text-red-400 border border-red-500/25 disabled:opacity-50",
};

const sizeClasses: Record<ButtonSize, string> = {
  // Cibles tactiles : 36 px minimum, 44 px en taille standard sur mobile.
  sm: "text-[13px] px-3 rounded-lg gap-1.5 h-9",
  md: "text-[14px] px-4 rounded-xl gap-2 h-11 sm:h-10",
  lg: "text-[15px] px-5 rounded-xl gap-2.5 h-12",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      loading = false,
      icon,
      children,
      className,
      disabled,
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={cn(
          "inline-flex items-center justify-center font-semibold active:scale-[0.98] transition-colors duration-150 cursor-pointer select-none whitespace-nowrap",
          variantClasses[variant],
          sizeClasses[size],
          className
        )}
        {...props}
      >
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        ) : (
          icon && <span className="shrink-0">{icon}</span>
        )}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";
