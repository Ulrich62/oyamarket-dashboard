import { cn } from "@/lib/utils";
import { forwardRef } from "react";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, className, id, ...props }, ref) => {
    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label
            htmlFor={id}
            className="block text-[13px] font-medium text-ink-2"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          className={cn(
            "w-full h-11 rounded-xl bg-bg-elev border border-line px-3.5 text-[14px] text-ink placeholder:text-ink-4 outline-none transition duration-150",
            "focus:border-accent focus:ring-4 focus:ring-accent/15",
            error && "border-red-500/60 focus:border-red-500 focus:ring-red-500/15",
            className
          )}
          {...props}
        />
        {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
        {hint && !error && <p className="text-xs text-ink-4">{hint}</p>}
      </div>
    );
  }
);
Input.displayName = "Input";

// ─── Textarea ────────────────────────────────────────────────────────────────

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, hint, className, id, ...props }, ref) => {
    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label
            htmlFor={id}
            className="block text-[13px] font-medium text-ink-2"
          >
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          className={cn(
            "w-full rounded-xl bg-bg-elev border border-line py-2.5 px-3.5 text-[14px] text-ink placeholder:text-ink-4 outline-none transition duration-150 resize-none",
            "focus:border-accent focus:ring-4 focus:ring-accent/15",
            error && "border-red-500/60 focus:border-red-500 focus:ring-red-500/15",
            className
          )}
          {...props}
        />
        {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
        {hint && !error && <p className="text-xs text-ink-4">{hint}</p>}
      </div>
    );
  }
);
Textarea.displayName = "Textarea";

