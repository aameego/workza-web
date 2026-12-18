import { useEffect, useMemo, useState } from "react";
import {
  Outlet,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import {
  ArrowLeft,
  ChevronRight,
  ChevronDown,
  LogOut,
  Menu,
  UsersRound,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  APP_NAV_ITEMS,
  navItemsFor,
  navLabel,
  crumbsForPath,
  isNavPathActive,
  normalizeAppPath,
  titleForPath,
} from "./navConfig";
import {
  displayNameFor,
  initialsFor,
  readSessionUser,
  roleLabelFor,
} from "./sessionUser";
import { api } from "../lib/apiClient";
import { useUnreadCount } from "../hooks/useNotifications";
import { useCorrectionsForReview } from "../hooks/useProfile";
import { clearAuthData, updateStoredUser } from "../lib/authStorage";
import { toVendorSlug } from "../lib/vendorPath";
import workzaLogo from "../assets/landing/workza-logo.png";
import { Avatar, cn, IconButton, SuccessToastHost } from "../design-system";
import HelpDeskButton from "../pages/support/HelpDeskButton";
import NotificationBellPopover from "../pages/notifications/NotificationBellPopover";

const sidebarToggleClass =
  "inline-flex size-[25px] shrink-0 cursor-pointer items-center justify-center rounded-wz-sm border-0 bg-transparent p-0 text-white hover:bg-white/10";

export default function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { vendorSlug } = useParams();
  const [user, setUser] = useState(() => readSessionUser());
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => localStorage.getItem("app-sidebar-collapsed") === "1",
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.innerWidth <= 900,
  );
  const [profileOpen, setProfileOpen] = useState(false);
  // Login doesn't return role permissions; pages gate on them, so load them before rendering.
  const [sessionReady, setSessionReady] = useState(
    () => user?.role === "Admin" || Array.isArray(user?.permissions),
  );

  useEffect(() => {
    let cancelled = false;
    api
      .get<{ permissions?: string[] | "all" }>("/auth/session")
      .then((session) => {
        if (!cancelled && Array.isArray(session?.permissions)) {
          updateStoredUser({ permissions: session.permissions });
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setSessionReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const vendorCode = useMemo(() => {
    if (vendorSlug) return vendorSlug;
    return toVendorSlug(user?.vendorName) || "app";
  }, [vendorSlug, user?.vendorName]);

  const currentPath = normalizeAppPath(location.pathname);
  // Direct URLs to a module the user can't see in the sidebar get an access-denied page (INT-FN-11).
  const navRoot = APP_NAV_ITEMS.find(
    (item) => currentPath === item.path || currentPath.startsWith(`${item.path}/`),
  );
  const routeBlocked = navRoot ? !navItemsFor(user).includes(navRoot) : false;
  const pageTitle = navRoot?.path === "/payroll" ? navLabel(navRoot, user) : titleForPath(location.pathname, location.search);
  const pageCrumbs = crumbsForPath(location.pathname, location.search);
  const vendorBase = `/${vendorCode}`;
  const displayName = displayNameFor(user);
  const roleLabel = roleLabelFor(user);
  const initials = initialsFor(displayName);

  const collapsedDesktop = sidebarCollapsed && !isMobile;

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 900px)");
    const onChange = (e: MediaQueryListEvent) => {
      setIsMobile(e.matches);
      if (e.matches) setSidebarCollapsed(false);
      else setMobileNavOpen(false);
    };
    setIsMobile(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    localStorage.setItem(
      "app-sidebar-collapsed",
      sidebarCollapsed ? "1" : "0",
    );
  }, [sidebarCollapsed]);

  useEffect(() => {
    setMobileNavOpen(false);
    setProfileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileNavOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const refresh = () => setUser(readSessionUser());
    window.addEventListener("storage", refresh);
    window.addEventListener("user-updated", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("user-updated", refresh);
    };
  }, []);

  const unread = useUnreadCount().data ?? 0;
  const canReviewCorrections =
    user?.role === "Admin" ||
    user?.role === "HR" ||
    Boolean(user?.permissions?.includes("employees:manage"));
  const pendingCorrections =
    useCorrectionsForReview("Pending", canReviewCorrections).data?.length ?? 0;

  const goTo = (path: string) => {
    navigate(`/${vendorCode}${path}`);
    if (isMobile) setMobileNavOpen(false);
  };

  const logout = () => {
    clearAuthData();
    navigate("/login", { replace: true });
  };

  const profileMenu = (
                <div
                  className="absolute right-0 top-[calc(100%+8px)] z-30 min-w-[220px] max-w-[280px] rounded-wz-xl border border-wz-border bg-white p-1.5 shadow-[0_12px_30px_rgba(24,24,24,0.12)]"
                  role="menu"
                >
                  {/* Figma Pattern/Profile Menu (359:48685): identity, My Profile, Sign Out */}
                  <div className="flex items-center gap-2.5 border-b border-wz-border px-3 py-2.5">
                    <Avatar initials={initials} src={user?.photoDisplayUrl || undefined} size="md" />
                    <div className="min-w-0">
                      <p className="m-0 truncate text-sm font-semibold text-wz-heading">{displayName}</p>
                      {user?.email ? <p className="m-0 truncate text-xs text-wz-text-muted">{user.email}</p> : null}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    className="w-full cursor-pointer rounded-wz-md border-0 border-b border-wz-border bg-transparent px-3 py-2.5 text-left text-sm font-semibold text-wz-heading hover:bg-wz-neutral-100"
                    onClick={() => goTo("/profile")}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <UsersRound size={18} />
                      My Profile
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="w-full cursor-pointer rounded-wz-md border-0 bg-transparent px-3 py-2.5 text-left text-sm font-semibold text-wz-error hover:bg-wz-neutral-100"
                    onClick={logout}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <LogOut size={18} />
                      Sign Out
                    </span>
                  </button>
                </div>
  );

  return (
    <div
      className={cn(
        "min-h-screen min-h-dvh bg-wz-surface font-sans text-wz-text",
      )}
    >
      {mobileNavOpen && isMobile && (
        <div
          className="fixed inset-0 z-[35] bg-[rgba(24,24,24,0.45)]"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden
        />
      )}

      <aside
        className={cn(
          "fixed bottom-0 left-0 top-0 z-40 flex h-screen h-dvh flex-col overflow-hidden border-0 bg-wz-sidebar p-0 text-white transition-[width,transform] duration-200 ease-in-out",
          collapsedDesktop ? "w-wz-sidebar-collapsed" : "w-wz-sidebar",
          // Figma "Mobile App - Side Menu" (173:52776): white 270 drawer, rounded right edge.
          isMobile && "max-[900px]:w-[270px] max-[900px]:rounded-r-wz-xl max-[900px]:bg-white",
          isMobile &&
            (mobileNavOpen
              ? "max-[900px]:translate-x-0"
              : "max-[900px]:-translate-x-[105%]"),
        )}
        aria-label="Main navigation"
      >
        <div className="flex min-h-0 flex-1 flex-col">
          <div
            className={cn(
              "box-border flex h-wz-topbar min-h-wz-topbar shrink-0 items-center justify-between gap-wz-2 border-b border-white/[0.08] px-wz-4",
              isMobile && "border-b-0 py-3",
              collapsedDesktop && "justify-center border-b-transparent p-0",
            )}
          >
            <img
              src={workzaLogo}
              alt="Workza"
              className={cn(
                "block h-[35px] w-auto max-w-[145px] object-contain object-left",
                !isMobile && "brightness-0 invert",
                collapsedDesktop && "h-8 max-w-8 object-center",
              )}
            />
            <div className={cn(collapsedDesktop && "hidden")}>
              {!isMobile && !sidebarCollapsed ? (
                <button
                  type="button"
                  className={sidebarToggleClass}
                  onClick={() => setSidebarCollapsed(true)}
                  aria-label="Collapse sidebar"
                >
                  <ArrowLeft size={20} strokeWidth={2} />
                </button>
              ) : null}
              {isMobile ? (
                <button
                  type="button"
                  className="inline-flex size-[25px] cursor-pointer items-center justify-center rounded-wz-sm border-0 bg-transparent p-0 text-wz-heading"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close menu"
                >
                  <ArrowLeft size={20} strokeWidth={2} />
                </button>
              ) : null}
            </div>
          </div>

          <nav
            className={cn(
              "flex min-h-0 flex-1 flex-col gap-wz-3 overflow-y-auto overflow-x-hidden px-wz-3 py-wz-4 [scrollbar-color:rgba(255,255,255,0.2)_transparent] [scrollbar-width:thin]",
              collapsedDesktop && "items-center px-[14px]",
            )}
          >
            {navItemsFor(user).map((item) => {
              const Icon = item.icon;
              const active = isNavPathActive(currentPath, item.path);
              return (
                <button
                  key={item.path}
                  type="button"
                  className={cn(
                    /* Figma Navigation/Nav Item: gap 10, 10/16/10/12 padding, 8 radius, 14 semibold #e8eefb, 18px icon */
                    "relative flex h-10 min-h-10 w-full cursor-pointer items-center gap-[10px] rounded-wz-md border-0 py-0 pl-3 pr-4 text-left text-sm font-semibold leading-5 tracking-normal transition-[background,color] duration-150 ease-in-out [&_svg]:size-[18px] [&_svg]:shrink-0",
                    isMobile
                      ? active
                        ? "bg-wz-primary text-white"
                        : "bg-transparent text-wz-heading hover:bg-wz-neutral-100"
                      : active
                        ? "bg-white text-wz-primary"
                        : "bg-transparent text-wz-sidebar-text hover:bg-white/[0.08]",
                    collapsedDesktop &&
                      "m-0 h-10 w-11 justify-center p-0",
                  )}
                  title={navLabel(item, user)}
                  onClick={() => goTo(item.path)}
                >
                  {active && !collapsedDesktop ? (
                    <span
                      className={cn(
                        "h-5 w-[3px] shrink-0 rounded-[2px]",
                        isMobile ? "bg-white" : "bg-wz-primary",
                      )}
                      aria-hidden
                    />
                  ) : null}
                  <Icon size={18} />
                  <span className={cn("flex-1 truncate", collapsedDesktop && "hidden")}>
                    {navLabel(item, user)}
                  </span>
                  {item.path === "/profile-corrections" &&
                  pendingCorrections > 0 &&
                  !collapsedDesktop ? (
                    <span className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-[#d92d20] px-1.5 py-0.5 text-[10px] leading-none font-bold text-white">
                      {pendingCorrections}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>
      </aside>

      <div
        className={cn(
          "flex min-h-screen min-h-dvh flex-col bg-wz-surface p-0 transition-[margin-left] duration-200 ease-in-out",
          collapsedDesktop ? "ml-wz-sidebar-collapsed" : "ml-wz-sidebar",
          "max-[900px]:ml-0",
        )}
      >
        {isMobile ? (
          /* Figma "Mobile app header" (173:51033): 64 tall, 17 side padding, 34.67 gaps; the title flexes so wider screens keep the icons right */
          <header className="sticky top-0 z-20 m-0 flex h-16 min-h-16 items-center gap-[34.67px] border-0 border-b border-wz-border bg-white px-[17px]">
            <button
              type="button"
              className="inline-flex size-[22px] shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent p-0"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
            >
              <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden>
                <path
                  d="M4.58333 8.25H17.4167M7.33333 13.75H14.6667"
                  strokeWidth="1.575"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  stroke="#1F5DA3"
                />
              </svg>
            </button>
            <h1 className="m-0 min-w-0 flex-1 truncate text-lg leading-[22px] font-bold text-wz-heading">
              {pageTitle}
            </h1>
            <NotificationBellPopover
              unread={unread}
              onViewAll={() => goTo("/notifications")}
              onNavigate={(p) => goTo(p)}
            />
            <div className="relative">
              <button
                type="button"
                className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-wz-full border-0 bg-transparent p-0"
                onClick={() => setProfileOpen((v) => !v)}
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                aria-label="Account menu"
              >
                <Avatar src={user?.photoDisplayUrl || undefined} initials={initials} size="xs" />
              </button>
              {profileOpen ? profileMenu : null}
            </div>
          </header>
        ) : (
        <header
          className={cn(
            /* Figma Navigation/Top Bar: always 60 tall, 24 side padding */
            "sticky top-0 z-20 m-0 flex h-wz-topbar min-h-wz-topbar items-center justify-between gap-wz-4 rounded-none border-0 border-b border-wz-border bg-white px-wz-6 py-0 max-[900px]:px-wz-4",
          )}
        >
          <div className="flex min-w-0 items-center gap-wz-3">
            {isMobile ? (
              <IconButton
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open menu"
              >
                <Menu size={20} />
              </IconButton>
            ) : (
              sidebarCollapsed && (
                <IconButton
                  onClick={() => setSidebarCollapsed(false)}
                  aria-label="Open sidebar"
                >
                  <Menu size={20} />
                </IconButton>
              )
            )}
            <div className="min-w-0">
              <h1 className="m-0 text-lg font-bold leading-[22px] text-wz-heading">
                {pageTitle}
              </h1>
              {pageCrumbs.length > 0 ? (
                <nav
                  className="mt-0.5 flex min-w-0 flex-wrap items-center gap-[5px] text-[10px] leading-[14px] text-wz-text-muted"
                  aria-label="Breadcrumb"
                >
                  <Link
                    to={`${vendorBase}${pageCrumbs[0]?.path || "/employees"}`}
                    className="inline-flex shrink-0 items-center text-wz-text-muted no-underline hover:text-wz-primary"
                    aria-label="Back"
                  >
                    <ArrowLeft className="size-2.5" aria-hidden />
                  </Link>
                  {pageCrumbs.map((crumb, index) => {
                    const isLast = index === pageCrumbs.length - 1;
                    return (
                      <span
                        key={`${crumb.label}-${index}`}
                        className="inline-flex min-w-0 items-center gap-[5px]"
                      >
                        {index > 0 ? (
                          <ChevronRight
                            className="size-2.5 shrink-0 text-wz-text-muted"
                            aria-hidden
                          />
                        ) : null}
                        {crumb.path && !isLast ? (
                          <Link
                            to={`${vendorBase}${crumb.path}`}
                            className="truncate text-wz-text-muted no-underline hover:text-wz-primary hover:underline"
                          >
                            {crumb.label}
                          </Link>
                        ) : (
                          <span
                            className="truncate font-semibold text-wz-primary"
                            aria-current="page"
                          >
                            {crumb.label}
                          </span>
                        )}
                      </span>
                    );
                  })}
                </nav>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-wz-3">
            <NotificationBellPopover
              unread={unread}
              onViewAll={() => goTo("/notifications")}
              onNavigate={(p) => goTo(p)}
            />

            <div className="relative">
              <button
                type="button"
                /* Figma user-profile chip: 4/6 padding, gap 8, 8 radius, #e5eaf3 border */
                className="box-border flex cursor-pointer items-center gap-wz-2 rounded-wz-md border border-[#e5eaf3] bg-wz-neutral-50 px-1.5 py-1 hover:bg-wz-neutral-100"
                onClick={() => setProfileOpen((v) => !v)}
                aria-expanded={profileOpen}
                aria-haspopup="menu"
              >
                <Avatar src={user?.photoDisplayUrl || undefined} initials={initials} size="xs" />
                <span className="text-left max-[900px]:hidden">
                  <strong className="block text-[10px] font-semibold leading-[14px] text-wz-heading">
                    {displayName}
                  </strong>
                  <span className="block text-[8px] font-normal leading-3 text-wz-text-muted">
                    {roleLabel}
                  </span>
                </span>
                <ChevronDown
                  size={14}
                  className="text-wz-heading"
                  strokeWidth={2}
                />
              </button>
              {profileOpen ? profileMenu : null}
            </div>
          </div>
        </header>
        )}

        <main className="min-w-0 flex-1 p-wz-6 max-[900px]:p-wz-4">
          {!sessionReady ? null : routeBlocked ? (
            <div className="flex flex-col items-start gap-wz-3 rounded-wz-xl border border-wz-border bg-white p-wz-6">
              <h1 className="m-0 text-lg font-bold text-wz-heading">Access denied</h1>
              <p className="m-0 text-sm text-wz-text-secondary">
                You do not have permission to open this page.
              </p>
            </div>
          ) : (
            <Outlet />
          )}
        </main>
        {sessionReady ? <HelpDeskButton /> : null}
        <SuccessToastHost />
      </div>
    </div>
  );
}
