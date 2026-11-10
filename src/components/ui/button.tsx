import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-[10px] border border-transparent bg-clip-padding font-semibold tracking-[-0.01em] whitespace-nowrap transition-[background-color,border-color,color,box-shadow,transform] duration-150 motion-reduce:transition-none cursor-pointer outline-none select-none active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-primary/25 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-brand hover:bg-primary/92 hover:shadow-[inset_0_1px_0_oklch(1_0_0/0.16),0_6px_16px_-6px_oklch(0.45_0.09_186/0.5)]",
        outline:
          "border-border bg-card text-foreground shadow-[0_1px_1px_oklch(0.3_0.04_190/0.05)] hover:border-foreground/15 hover:bg-muted/60 dark:border-input dark:bg-input/30",
        secondary:
          "border border-border bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost:
          "text-foreground hover:bg-muted dark:hover:bg-muted/50",
        destructive:
          "bg-destructive text-destructive-foreground shadow-xs hover:bg-destructive/90",
        link: "text-primary underline-offset-4 hover:underline hover:text-primary/80",
      },
      size: {
        default:
          "h-11 gap-2 px-4 rounded-[10px] text-sm sm:h-10 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        xs: "h-6 gap-1 rounded-md px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 max-sm:min-h-10 gap-1.5 rounded-lg px-3 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-12 gap-2.5 rounded-xl px-5 text-[15px] has-data-[icon=inline-end]:pr-3.5 has-data-[icon=inline-start]:pl-3.5",
        icon: "size-9 rounded-xl",
        "icon-xs":
          "size-6 rounded-md in-data-[slot=button-group]:rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-8 max-sm:size-10 rounded-lg in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-11 rounded-xl",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export function ButtonLoader({
  className,
  label,
}: {
  className?: string;
  label?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span className="inline-flex items-center gap-1">
        <span className="size-1.5 rounded-full bg-current animate-bounce motion-reduce:animate-none [animation-delay:-0.3s]" />
        <span className="size-1.5 rounded-full bg-current animate-bounce motion-reduce:animate-none [animation-delay:-0.15s]" />
        <span className="size-1.5 rounded-full bg-current animate-bounce motion-reduce:animate-none" />
      </span>
      {label ? <span className="font-medium text-xs">{label}</span> : null}
    </span>
  );
}

interface ButtonProps extends ButtonPrimitive.Props, VariantProps<typeof buttonVariants> {
  loading?: boolean;
  loadingText?: string;
}

function Button({
  className,
  variant = "default",
  size = "default",
  loading = false,
  loadingText,
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <ButtonPrimitive
      data-slot="button"
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      className={cn(buttonVariants({ variant, size, className }), loading && "cursor-wait opacity-90")}
      {...props}
    >
      {loading ? <ButtonLoader label={loadingText} /> : children}
    </ButtonPrimitive>
  );
}

export { Button, buttonVariants };
