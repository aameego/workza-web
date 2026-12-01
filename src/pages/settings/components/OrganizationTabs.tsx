import { useEffect, useState } from "react";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { cn } from "../../../design-system";
import workzaLogo from "../../../assets/landing/workza-logo.png";

const SETTINGS_TABS = [
  "Organization",
  "Roles & Access",
  "Configuration",
  "Shifts & Week Off",
  "Holidays",
  "Leave Policy",
  "Probation",
  "Salary",
  "Overtime",
] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number];

// const TAB_ITEMS = SETTINGS_TABS.map((tab) => ({ value: tab, label: tab }));

export interface OrganizationTabsProps {
  activeTab: SettingsTab;
  onTabChange: (tab: SettingsTab) => void;
}

export function OrganizationTabs({
  activeTab,
  onTabChange,
}: OrganizationTabsProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Lock the page behind the drawer and let Escape close it.
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [drawerOpen]);

  const chooseTab = (tab: SettingsTab) => {
    onTabChange(tab);
    setDrawerOpen(false);
  };

  return (
    <>
      {/* Figma mobile "Settings section selector": full-width 44px chip showing the
          current section. Tapping it opens the section drawer (Figma mobile side
          menu) so every section is reachable without a cramped tab strip. */}
      <button
        type="button"
        className="flex h-11 w-full shrink-0 cursor-pointer items-center rounded-[6px] border border-[#dee3e8] bg-white px-3 text-left min-[900px]:hidden"
        onClick={() => setDrawerOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={drawerOpen}
      >
        <span className="sr-only">Settings section:</span>
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-wz-primary">
          {activeTab}
        </span>
        <ChevronRight
          size={16}
          className="shrink-0 text-wz-text-muted"
          aria-hidden
        />
      </button>

      {drawerOpen ? (
        <div className="fixed inset-0 z-50 min-[900px]:hidden">
          <div
            className="absolute inset-0 bg-[rgba(24,24,24,0.45)]"
            onClick={() => setDrawerOpen(false)}
            aria-hidden
          />
          {/* Figma "Mobile App - Side Menu": white 270 drawer, rounded right edge. */}
          <aside
            className="absolute inset-y-0 left-0 flex w-[270px] max-w-[85vw] flex-col overflow-y-auto rounded-r-wz-xl bg-white shadow-[0_20px_50px_rgba(15,23,42,0.18)]"
            role="dialog"
            aria-modal="true"
            aria-label="Settings sections"
          >
            <div className="flex h-16 shrink-0 items-center justify-between gap-3 px-4">
              <img
                src={workzaLogo}
                alt="Workza"
                className="block h-[35px] w-auto max-w-[145px] object-contain object-left"
              />
              <button
                type="button"
                className="inline-flex size-[25px] shrink-0 cursor-pointer items-center justify-center rounded-wz-sm border-0 bg-transparent p-0 text-wz-heading hover:bg-wz-neutral-100"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close settings menu"
              >
                <ArrowLeft size={20} strokeWidth={2} />
              </button>
            </div>

            <nav
              className="flex flex-col gap-1 px-3 pb-6 pt-2"
              aria-label="Settings sections"
            >
              {SETTINGS_TABS.map((tab) => {
                const active = activeTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => chooseTab(tab)}
                    className={cn(
                      "relative flex h-12 w-full cursor-pointer items-center rounded-wz-md border-0 px-4 text-left text-sm font-semibold transition-colors",
                      active
                        ? "bg-wz-primary text-white"
                        : "bg-transparent text-wz-heading hover:bg-wz-neutral-100",
                    )}
                  >
                    {active ? (
                      <span
                        className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-full bg-white"
                        aria-hidden
                      />
                    ) : null}
                    {tab}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-wz-2 border-b border-wz-neutral-200 max-[900px]:hidden">
        {SETTINGS_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            onClick={() => onTabChange(tab)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-wz-md border px-wz-4 py-[7px] text-sm font-semibold transition-colors",
              activeTab === tab
                ? "border-b border-wz-primary bg-white font-semibold text-wz-primary"
                : "border-transparent text-wz-text-muted hover:text-wz-heading hover:bg-wz-neutral-50",
            )}
          >
            {tab}
          </button>
        ))}
      </div>
    </>
  );
}
