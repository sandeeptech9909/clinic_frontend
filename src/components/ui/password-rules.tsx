import { cn } from "@/lib/utils";

/** Same rules as the API's clinicPasswordError, shown while the person types. */
export const PASSWORD_RULES = [
  { label: "8 or more characters", test: (value: string) => value.length >= 8 && value.length <= 128 },
  { label: "One lowercase letter", test: (value: string) => /[a-z]/.test(value) },
  { label: "One uppercase letter", test: (value: string) => /[A-Z]/.test(value) },
  { label: "One number", test: (value: string) => /[0-9]/.test(value) },
  { label: "One symbol, such as ! or @", test: (value: string) => /[^A-Za-z0-9]/.test(value) },
] as const;

export function passwordIssue(password: string) {
  return PASSWORD_RULES.find((rule) => !rule.test(password))?.label ?? null;
}

export function PasswordRules({ password, className }: { password: string; className?: string }) {
  return (
    <ul className={cn("space-y-1 text-xs", className)} aria-label="Password format">
      {PASSWORD_RULES.map((rule) => {
        const ok = rule.test(password);
        return (
          <li key={rule.label} className={ok ? "text-primary" : "text-muted-foreground"}>
            {ok ? "✓" : "•"} {rule.label}
          </li>
        );
      })}
    </ul>
  );
}
