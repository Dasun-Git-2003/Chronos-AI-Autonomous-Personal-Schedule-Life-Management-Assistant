import React, { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import {
  BarChart3,
  Bell,
  Bot,
  Brain,
  CalendarDays,
  CheckSquare,
  Clock,
  Gift,
  HelpCircle,
  Home,
  LogOut,
  Mail,
  Menu,
  Moon,
  PanelLeftOpen,
  PanelLeftClose,
  Settings,
  Shield,
  Sun,
  Target,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { ChronosLogo } from "@/components/ChronosLogo";
import { UserManualModal } from "@/components/UserManualModal";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { to: "/", label: "Overview", icon: Home },
  { to: "/tasks", label: "Tasks", icon: CheckSquare },
  { to: "/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/schedule", label: "My Schedule", icon: Clock },
  { to: "/assistant", label: "AI Assistant", icon: Bot },
  { to: "/special-dates", label: "Special Dates", icon: Gift },
  { to: "/contacts", label: "Contacts", icon: Users },
  { to: "/reminders", label: "Reminders", icon: Bell },
  { to: "/goals", label: "Goals", icon: Target },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/emails", label: "Email History", icon: Mail },
  { to: "/memory", label: "Memory", icon: Brain },
  { to: "/settings", label: "Settings", icon: Settings },
];

const ADMIN_NAV_ITEMS = [
  { to: "/admin/users", label: "User Management", icon: UserCog },
  { to: "/admin/analytics", label: "Platform Analytics", icon: BarChart3 },
];

export function AppShell() {
  const { user, theme, toggleTheme, logout } = useAuth();
  const isAdmin = user?.role === "admin";
  const navItems = isAdmin ? ADMIN_NAV_ITEMS : NAV_ITEMS;
  const [expanded, setExpanded] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);

  const manualStorageKey = user ? `chronos_user_manual_seen_${user.id || user.email}` : null;

  useEffect(() => {
    if (!manualStorageKey || isAdmin) return;
    const seen = localStorage.getItem(manualStorageKey) === "true";
    if (!seen) {
      setManualOpen(true);
    }
  }, [manualStorageKey, isAdmin]);

  const handleCloseManual = (dontShowAgain: boolean) => {
    setManualOpen(false);
    if (manualStorageKey && dontShowAgain) {
      localStorage.setItem(manualStorageKey, "true");
    }
  };

  const railContent = (isDrawer = false) => (
    <div className="flex h-full flex-col justify-between py-4 px-2.5 text-white">
      <div className="space-y-4">
        {/* Brand emblem */}
        <div
          className={cn(
            "flex items-center px-1.5",
            expanded || isDrawer ? "justify-between" : "justify-center"
          )}
        >
          <div className="flex items-center gap-2.5">
            <ChronosLogo size="sm" showText={expanded || isDrawer} lightText />
          </div>
          {!isDrawer && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
              title={expanded ? "Icon rail mode" : "Show labels"}
              className="hidden lg:inline-flex rounded-lg p-1.5 text-white/75 hover:bg-white/15 hover:text-white cursor-pointer"
            >
              {expanded ? (
                <PanelLeftClose className="h-4 w-4" />
              ) : (
                <PanelLeftOpen className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>

        {/* Navigation icons */}
        {isAdmin && (expanded || isDrawer) && (
          <div className="mx-1.5 flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-white/90">
            <Shield className="h-3.5 w-3.5" />
            Admin Portal
          </div>
        )}
        <nav className="space-y-1" aria-label="Main navigation">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              onClick={() => setMobileOpen(false)}
              title={!expanded && !isDrawer ? label : undefined}
              className={({ isActive }) =>
                cn(
                  "group flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-medium transition-all",
                  isActive
                    ? "bg-white/22 text-white shadow-sm ring-1 ring-white/30"
                    : "text-white/75 hover:bg-white/12 hover:text-white",
                  !expanded && !isDrawer && "justify-center px-0 h-10 w-10 mx-auto"
                )
              }
            >
              <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              {(expanded || isDrawer) && <span className="truncate">{label}</span>}
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Bottom utility controls */}
      <div className="space-y-1.5 border-t border-white/15 pt-3">
        {!isAdmin && (
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              setManualOpen(true);
            }}
            title="User Manual"
            aria-label="Open User Manual"
            className={cn(
              "flex items-center gap-3 rounded-xl px-2.5 py-2 text-xs font-medium text-white/80 hover:bg-white/15 hover:text-white cursor-pointer",
              !expanded && !isDrawer ? "justify-center px-0 h-10 w-10 mx-auto" : "w-full"
            )}
          >
            <HelpCircle className="h-[18px] w-[18px] shrink-0" />
            {(expanded || isDrawer) && <span className="truncate">User Manual</span>}
          </button>
        )}

        <button
          type="button"
          onClick={toggleTheme}
          title="Toggle color theme"
          aria-label="Toggle color theme"
          className={cn(
            "flex items-center gap-3 rounded-xl px-2.5 py-2 text-xs font-medium text-white/80 hover:bg-white/15 hover:text-white cursor-pointer",
            !expanded && !isDrawer ? "justify-center px-0 h-10 w-10 mx-auto" : "w-full"
          )}
        >
          {theme === "dark" ? (
            <Sun className="h-[18px] w-[18px] shrink-0" />
          ) : (
            <Moon className="h-[18px] w-[18px] shrink-0" />
          )}
          {(expanded || isDrawer) && <span>{theme === "dark" ? "Light Mode" : "Dark Mode"}</span>}
        </button>

        {user && (
          <button
            type="button"
            onClick={() => void logout()}
            title={`Sign out (${user.email})`}
            aria-label="Sign out"
            className={cn(
              "flex items-center gap-3 rounded-xl px-2.5 py-2 text-xs font-medium text-white/80 hover:bg-white/15 hover:text-white cursor-pointer",
              !expanded && !isDrawer ? "justify-center px-0 h-10 w-10 mx-auto" : "w-full"
            )}
          >
            <LogOut className="h-[18px] w-[18px] shrink-0" />
            {(expanded || isDrawer) && <span className="truncate">Sign out</span>}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground p-0 lg:p-3 gap-0 lg:gap-3">
      {/* Desktop Violet Gradient Rail */}
      <aside
        className={cn(
          "hidden lg:block shrink-0 rounded-2xl chronos-rail transition-all duration-200 overflow-hidden",
          expanded ? "w-56" : "w-[68px]"
        )}
      >
        <div className="sticky top-3 h-[calc(100vh-1.5rem)] overflow-y-auto">
          {railContent(false)}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/65 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 chronos-rail">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="absolute right-3 top-4 rounded-lg p-1.5 text-white/80 hover:bg-white/15"
            >
              <X className="h-4 w-4" />
            </button>
            {railContent(true)}
          </aside>
        </div>
      )}

      {/* Main Obsidian Workspace Frame */}
      <div className="flex flex-1 flex-col min-w-0 lg:rounded-2xl lg:border lg:border-border lg:bg-card/45 overflow-hidden">
        <header className="flex h-14 items-center justify-between border-b border-border px-4 lg:hidden bg-card">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="rounded-lg p-2 text-muted-foreground hover:bg-muted"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-semibold tracking-tight">Chronos AI</span>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="rounded-lg p-2 text-muted-foreground hover:bg-muted"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-5 lg:p-5 overflow-x-hidden">
          <Outlet />
        </main>
      </div>

      {/* First-Comer Popup User Manual */}
      <UserManualModal
        open={manualOpen}
        userName={user?.full_name}
        onClose={handleCloseManual}
      />
    </div>
  );
}
