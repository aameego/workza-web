import { useRef } from "react";
import { CalendarDays, X } from "lucide-react";

export type DateFilterProps = {
  /** YYYY-MM-DD, or "" when no date is picked. */
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
};

/** "23/09/2026" from "2026-09-23" (no timezone maths: it is a calendar day). */
const display = (v: string) => v.split("-").reverse().join("/");

/**
 * Figma Data/Filter Toolbar "Select Date" chip: same face as FilterSelect, with
 * the native date picker sitting invisibly on top and an X to clear.
 */
export function DateFilter({ value, onChange, placeholder = "Select Date" }: DateFilterProps) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <label className="relative inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-wz-md border border-wz-border bg-white px-3 text-[13px] text-wz-text-muted hover:border-wz-neutral-400 has-[input:focus-visible]:border-wz-primary">
      <span className="leading-[normal] whitespace-nowrap">{value ? display(value) : placeholder}</span>
      {value ? (
        <button
          type="button"
          aria-label="Clear date"
          className="relative z-10 inline-flex cursor-pointer border-0 bg-transparent p-0 text-wz-text-muted"
          onClick={(e) => {
            e.preventDefault();
            onChange("");
          }}
        >
          <X size={12} />
        </button>
      ) : (
        <CalendarDays size={12} aria-hidden />
      )}
      <input
        ref={ref}
        type="date"
        aria-label={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onClick={() => ref.current?.showPicker?.()}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      />
    </label>
  );
}
