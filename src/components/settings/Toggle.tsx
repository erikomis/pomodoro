import { cn } from "@/lib/cn";

interface Props {
  checked: boolean;
  onChange: (value: boolean) => void;
}

export default function Toggle({ checked, onChange }: Props) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      className={cn(
        "relative w-14 h-8 rounded-full border-none cursor-pointer transition-colors duration-200 shrink-0",
        checked ? "bg-accent" : "bg-border"
      )}
      onClick={() => onChange(!checked)}
    >
      <span
        className={cn(
          "absolute top-1 left-1 w-6 h-6 rounded-full bg-white transition-transform duration-200",
          checked ? "translate-x-6" : "translate-x-0"
        )}
      />
    </button>
  );
}
