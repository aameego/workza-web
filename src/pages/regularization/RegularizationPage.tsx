import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "../../design-system";
import { useRegularizationDashboard } from "../../hooks/useRegularization";
import { readSessionUser } from "../../layouts/sessionUser";
import { canDirectEditAttendance } from "../attendance/attendanceAccess";
import { RegularizationRequests } from "./RegularizationRequests";

/**
 * Figma Regularization by role:
 * - Admin/HR (359:59065): every request, "Edit Records" opens the direct-edit page.
 * - Employee (359:59119): own requests, "Submit Request" opens the fix form.
 * - Manager (359:59138 / 359:59163): My Requests | Team Requests pills.
 */
export default function RegularizationPage() {
  const user = readSessionUser();
  const navigate = useNavigate();
  const { vendorSlug } = useParams();
  const dashboard = useRegularizationDashboard();
  const canApprove = Boolean(dashboard.data?.canApprove);
  const isAdminOrHr = user?.role === "Admin" || user?.role === "HR";
  const [view, setView] = useState<"mine" | "team">("mine");
  const go = (path: string) => navigate(`/${vendorSlug}/regularization/${path}`);

  if (isAdminOrHr) {
    return (
      <div className="flex flex-col gap-5">
        <RegularizationRequests
          scope="org"
          canApprove={canApprove}
          action={canDirectEditAttendance(user) ? { label: "Edit Records", onClick: () => go("edit") } : undefined}
        />
        {/* Not in the new Figma; kept so Admin/HR can still set monthly limits and windows. */}
        <Button variant="secondary" size="sm" className="self-start" onClick={() => go("settings")}>
          Regularization settings
        </Button>
      </div>
    );
  }

  const hasTeam = Boolean(dashboard.data?.hasTeam);
  const scope = hasTeam ? view : "mine";
  return (
    <div className="flex flex-col gap-5 max-md:gap-4">
      {hasTeam ? (
        <div role="tablist" aria-label="Requests" className="flex gap-2">
          {(
            [
              ["mine", "My Requests"],
              ["team", "Team Requests"],
            ] as const
          ).map(([v, label]) => (
            <Button
              key={v}
              role="tab"
              aria-selected={scope === v}
              size="sm"
              variant={scope === v ? "primary" : "secondary"}
              className="min-h-8 rounded-[8px] px-3"
              onClick={() => setView(v)}
            >
              {label}
            </Button>
          ))}
        </div>
      ) : null}
      {/* Keyed so switching view starts with fresh filters. */}
      <RegularizationRequests
        key={scope}
        scope={scope}
        canApprove={canApprove}
        action={scope === "mine" ? { label: "Submit Request", onClick: () => go("edit") } : undefined}
      />
    </div>
  );
}
