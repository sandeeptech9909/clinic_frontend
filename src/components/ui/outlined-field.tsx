"use client";

import { cn } from "@/lib/utils";
import { Eye, EyeOff } from "lucide-react";
import { forwardRef, useState, type ComponentProps, type ReactNode } from "react";

/**
 * A boxed field with its label sitting in the top border (an outlined field): the box turns brand
 * teal while typing, green when the value checks out, red with a message when it does not.
 * The visible label is drawn in a fieldset legend; screen readers get a real <label>.
 */
export function OutlinedField({
  id,
  label,
  children,
  leading,
  trailing,
  hint,
  error,
  valid = false,
  invalid = false,
  multiline = false,
  className,
}: {
  id: string;
  label: ReactNode;
  children: ReactNode;
  /** Before the value: a flag and +91, an icon. */
  leading?: ReactNode;
  /** After the value: show/hide, a status icon. */
  trailing?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  /** The value is checked and fine: green box. */
  valid?: boolean;
  /** Red box with no message of its own (the message sits on a related field). */
  invalid?: boolean;
  /** Grows with its content (chips), instead of one line. */
  multiline?: boolean;
  className?: string;
}) {
  const tone = error || invalid ? "error" : valid ? "valid" : "idle";
  return (
    <div className={cn("min-w-0", className)}>
      <div
        className={cn(
          "group relative flex items-center gap-3 rounded-xl bg-card px-4 transition-colors",
          multiline ? "min-h-[58px] flex-wrap py-3" : "h-[58px]",
        )}
      >
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
        {leading ? <span className="flex shrink-0 items-center gap-2 text-[15px] font-medium text-foreground">{leading}</span> : null}
        {children}
        {trailing ? <span className="flex shrink-0 items-center">{trailing}</span> : null}
        <fieldset
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-x-0 -top-2 bottom-0 m-0 min-w-0 rounded-xl border px-3 transition-[border-color,box-shadow]",
            tone === "error"
              ? "border-destructive group-focus-within:border-[1.5px]"
              : tone === "valid"
                ? "border-success group-focus-within:border-[1.5px]"
                : "border-border group-hover:border-foreground/20 group-focus-within:border-[1.5px] group-focus-within:border-primary",
          )}
        >
          <legend
            className={cn(
              "px-1.5 text-[13px] leading-4 font-medium transition-colors",
              tone === "error" ? "text-destructive" : tone === "valid" ? "text-success" : "text-muted-foreground group-focus-within:text-primary",
            )}
          >
            {label}
          </legend>
        </fieldset>
      </div>
      {error ? (
        <p id={`${id}-error`} aria-live="polite" className="mt-1.5 px-1 text-xs font-medium text-destructive">
          {error}
        </p>
      ) : hint ? (
        <div id={`${id}-hint`} className="mt-1.5 px-1 text-xs leading-relaxed text-muted-foreground">
          {hint}
        </div>
      ) : null}
    </div>
  );
}

/** The input inside an OutlinedField: no border of its own, fills the box. */
export const outlinedInputClass =
  "h-full min-w-0 flex-1 bg-transparent text-[15px] font-medium text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground/45 autofill:shadow-[inset_0_0_0_40px_var(--card)]";

export const OutlinedInput = forwardRef<HTMLInputElement, ComponentProps<"input"> & { valid?: boolean }>(function OutlinedInput({ className, valid, ...props }, ref) {
  return <input ref={ref} className={cn(outlinedInputClass, valid && "text-success", className)} {...props} />;
});

/** A password box with show/hide, in the same outlined style. */
export function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete = "current-password",
  error,
  hint,
  autoFocus,
  placeholder,
  describedBy,
  valid = false,
  onBlur,
}: {
  id: string;
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  error?: ReactNode;
  hint?: ReactNode;
  autoFocus?: boolean;
  placeholder?: string;
  describedBy?: string;
  valid?: boolean;
  onBlur?: () => void;
}) {
  const [show, setShow] = useState(false);
  // A password typed with Caps Lock on is the commonest "wrong password": say so while typing.
  const [capsOn, setCapsOn] = useState(false);
  const capsHint = capsOn ? <span className="font-medium text-warning">Caps Lock is on.</span> : null;
  return (
    <OutlinedField
      id={id}
      label={label}
      error={error}
      hint={capsHint ?? hint}
      valid={valid}
      trailing={
        <button
          type="button"
          onClick={() => setShow((current) => !current)}
          aria-label={show ? "Hide password" : "Show password"}
          aria-pressed={show}
          className="-mr-1 grid size-9 place-items-center rounded-lg text-muted-foreground/70 transition-colors hover:bg-muted hover:text-foreground"
        >
          {show ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
        </button>
      }
    >
      <OutlinedInput
        id={id}
        type={show ? "text" : "password"}
        value={value}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : describedBy}
        onChange={(event) => onChange(event.target.value)}
        onKeyUp={(event) => setCapsOn(event.getModifierState?.("CapsLock") ?? false)}
        onBlur={() => {
          setCapsOn(false);
          onBlur?.();
        }}
        className={cn(!show && value && "tracking-[0.2em]")}
        required
      />
    </OutlinedField>
  );
}

/** India's flag and +91 for phone boxes. */
export function IndiaPrefix() {
  return (
    <>
      <span className="relative grid size-6 overflow-hidden rounded-full ring-1 ring-black/5" aria-hidden="true">
        <span className="absolute inset-x-0 top-0 h-1/3 bg-[#ff9933]" />
        <span className="absolute inset-x-0 top-1/3 h-1/3 bg-white" />
        <span className="absolute inset-x-0 bottom-0 h-1/3 bg-[#138808]" />
        <span className="absolute top-1/2 left-1/2 size-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#000080]" />
      </span>
      <span>+91</span>
    </>
  );
}

/** The primary action on the sign-in pages: full width, brand gradient. */
export const authButtonClass =
  "flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 text-[15px] font-semibold text-primary-foreground transition-[transform,opacity,background-color,box-shadow] hover:shadow-brand hover:bg-primary/92 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-55";
