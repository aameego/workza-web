import { cn } from "../../design-system";
import type { LeaveMetricCard } from "./leaveViewModel";

export type LeaveMetricsProps = {
  metrics: LeaveMetricCard[];
  className?: string;
};

const hintToneClass: Record<string, string> = {
  blue: "bg-[#eef4ff] text-[#1f5da3]",
  green: "bg-[#ecfdf5] text-[#12b76a]",
  amber: "bg-[#fffbeb] text-[#f79009]",
  red: "bg-[rgba(234,88,12,0.09)] text-[#d92d20]",
  purple: "bg-[#f4ebff] text-[#7a28d9]",
};

export default function LeaveMetrics({ metrics, className }: LeaveMetricsProps) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-4 md:grid-cols-4",
        className,
      )}
    >
      {metrics.map((m) => {
        const valueText = String(m.value ?? "");
        const valueSizeClass =
          valueText.length >= 10
            ? "text-[clamp(16px,10.5cqi,24px)] leading-[1.25]"
            : "text-[clamp(20px,13cqi,28px)] leading-[1.22]";
        return (
          <div
            key={m.key}
            className="@container flex min-w-0 flex-col gap-1 overflow-hidden rounded-xl border border-[#dee2e6] bg-white p-4 shadow-[0px_2px_8px_0px_rgba(0,0,0,0.03)]"
          >
            <p className="m-0 text-[10px] leading-[14px] font-bold tracking-[0.8px] xl:whitespace-nowrap text-[#6c757d] uppercase">
              {m.label}
            </p>
            <p className={cn("m-0 font-bold tracking-[-0.5px] text-[#0a1f4a] [overflow-wrap:anywhere]", valueSizeClass)}>
              {m.value}
            </p>
            {m.hint ? (
              <span
                className={cn(
                  "inline-flex w-fit max-w-full rounded-[5px] px-[7px] py-[3px] text-[10px] leading-[13px] font-semibold whitespace-nowrap",
                  hintToneClass[m.hintTone || "blue"] || hintToneClass.blue,
                )}
              >
                {m.hint}
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
