import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { cn } from "../cn";

export type FieldProps = {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  className?: string;
  children: ReactNode;
};

/** Label + control + hint/error — Figma Form wrapper */
export function Field({
  label,
  htmlFor,
  required = false,
  hint,
  error,
  className,
  children,
}: FieldProps) {
  // Tie the message to the control so screen readers announce it on focus.
  const messageId = htmlFor && (error || hint) ? `${htmlFor}-${error ? "error" : "hint"}` : undefined;
  const control =
    messageId && isValidElement(children)
      ? cloneElement(children as ReactElement<{ "aria-describedby"?: string }>, { "aria-describedby": messageId })
      : children;

  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label
        className="text-[13px] font-semibold leading-[18px] text-wz-heading"
        htmlFor={htmlFor}
      >
        {label}
        {required ? (
          <span className="ml-1 text-wz-error" aria-hidden>
            *
          </span>
        ) : null}
      </label>
      {control}
      {error ? (
        <p id={messageId} className="m-0 text-xs leading-4 text-wz-error" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={messageId} className="m-0 text-xs leading-4 text-wz-text-muted">{hint}</p>
      ) : null}
    </div>
  );
}
