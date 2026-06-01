import { type ButtonHTMLAttributes, forwardRef, type ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  leading?: ReactNode;
}

const VARIANT_CLASSES: Record<Variant, string> = {
  primary:
    "bg-accent text-white shadow-sm shadow-blue-600/20 hover:bg-accent-hover active:bg-blue-700 focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:bg-neutral-300 disabled:text-neutral-500 disabled:shadow-none dark:disabled:bg-neutral-800 dark:disabled:text-neutral-500",
  secondary:
    "border border-border bg-white text-neutral-900 shadow-sm hover:border-neutral-300 hover:bg-neutral-50 active:bg-neutral-100 focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface dark:border-border-dark dark:bg-neutral-950 dark:text-neutral-100 dark:hover:border-neutral-700 dark:hover:bg-neutral-900",
  ghost:
    "bg-transparent text-neutral-700 hover:bg-neutral-100 active:bg-neutral-200 focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface dark:text-neutral-300 dark:hover:bg-neutral-900 dark:active:bg-neutral-800",
  danger:
    "bg-red-600 text-white shadow-sm shadow-red-600/20 hover:bg-red-700 active:bg-red-800 focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
};

const SIZE_CLASSES: Record<Size, string> = {
  sm: "min-h-9 px-3 text-sm",
  md: "min-h-11 px-4 text-sm",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    { variant = "primary", size = "md", leading, className, children, ...rest },
    ref,
  ) {
    const classes = [
      "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors",
      "disabled:cursor-not-allowed disabled:opacity-60",
      VARIANT_CLASSES[variant],
      SIZE_CLASSES[size],
      className ?? "",
    ].join(" ");
    return (
      <button ref={ref} className={classes} {...rest}>
        {leading}
        {children}
      </button>
    );
  },
);
