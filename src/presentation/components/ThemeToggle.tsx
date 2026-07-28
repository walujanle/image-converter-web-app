import { Button } from "@/presentation/components/ui/Button";
import { MoonIcon, SunIcon } from "@/presentation/components/ui/Icon";
import { useTheme } from "@/presentation/hooks/useTheme";

export function ThemeToggle() {
  const { resolved, toggle } = useTheme();
  const label =
    resolved === "dark" ? "Switch to light mode" : "Switch to dark mode";
  return (
    <Button
      variant="ghost"
      size="sm"
      className="min-h-10 w-10 rounded-full p-0"
      aria-label={label}
      title={label}
      onClick={toggle}
    >
      {resolved === "dark" ? <SunIcon /> : <MoonIcon />}
    </Button>
  );
}
