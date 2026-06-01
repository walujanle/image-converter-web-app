import { useId } from "react";

export interface ToggleProps {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  id?: string;
  disabled?: boolean;
}

export function Toggle({
  label,
  checked,
  onChange,
  id,
  disabled = false,
}: ToggleProps) {
  const generatedId = useId();
  const toggleId = id ?? generatedId;
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <label
        htmlFor={toggleId}
        className={[
          "text-sm font-medium text-neutral-700 dark:text-neutral-300",
          disabled ? "opacity-50" : "",
        ].join(" ")}
      >
        {label}
      </label>
      <button
        type="button"
        role="switch"
        id={toggleId}
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={[
          "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
          checked ? "bg-accent" : "bg-neutral-300 dark:bg-neutral-800",
          disabled ? "cursor-not-allowed opacity-50" : "",
        ].join(" ")}
      >
        <span
          className={[
            "inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform",
            checked ? "translate-x-5" : "translate-x-0.5",
          ].join(" ")}
        />
      </button>
    </div>
  );
}
