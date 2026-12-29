import { useState, useEffect } from "react";
import { NavLink, useLocation } from "react-router";
import { storage } from "../storage";
import { countOpenAlerts } from "../../../lib/alert-state";
import {
  House,
  Heart,
  Bell,
  BellRing,
  Search,
  Settings,
  ShoppingBag,
  Activity,
  Building2,
  ClipboardList,
  PackageSearch,
  LineChart,
  DollarSign,
  TrendingDown,
} from "lucide-react";

const navItems = [
  { to: "/", icon: House, label: "Home" },
  { to: "/search", icon: Search, label: "Search" },
  { to: "/watchlist", icon: Heart, label: "Saved" },
  { to: "/alerts", icon: Bell, label: "Alerts" },
  { to: "/drops", icon: TrendingDown, label: "Drops" },
  { to: "/restock-watches", icon: BellRing, label: "Restock Watches" },
  { to: "/rates", icon: DollarSign, label: "Rates" },
  { to: "/stats", icon: LineChart, label: "Stats" },
  { to: "/health", icon: Activity, label: "Health" },
  {
    to: "/distributor-analysis",
    icon: Building2,
    label: "Distributor Analysis",
  },
  { to: "/sourcing", icon: PackageSearch, label: "Sourcing" },
  { to: "/build-order", icon: ClipboardList, label: "Plan Order" },
  { to: "/settings", icon: Settings, label: "Settings" },
];

export function Sidebar() {
  const [alertsBadge, setAlertsBadge] = useState(0);
  const { pathname } = useLocation();

  useEffect(() => {
    const load = async () => {
      try {
        // Match the mobile Alerts tab badge (hooks/use-alert-badge): every
        // non-triggered price alert (countOpenAlerts, so the badge matches the
        // cards the Alerts page renders) + date reminders + restock watches.
        // The desktop previously counted *unread notifications* here — a
        // different sub-tab's data — so the two platforms disagreed. Unread
        // stays visible on the Alerts page's Notifications sub-tab.
        const [alerts, reminders, watches] = await Promise.all([
          storage.getAlerts(),
          storage.getBackOrderReminders(),
          storage.getStockWatches(),
        ]);
        setAlertsBadge(
          countOpenAlerts(alerts) + reminders.length + watches.length,
        );
      } catch {
        // best-effort — badge stays hidden
      }
    };
    void load();
    const onFocus = () => {
      void load();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [pathname]);

  return (
    <aside className="flex flex-col w-16 lg:w-56 h-screen bg-surface-light dark:bg-surface-dark border-r border-gray-200 dark:border-gray-700 shadow-sm shrink-0">
      <div className="flex items-center gap-2 px-4 h-16 shrink-0 border-b border-gray-200 dark:border-gray-700">
        <ShoppingBag className="w-8 h-8 p-1.5 rounded-xl bg-brand-600 text-white shrink-0" />
        <span className="hidden lg:block font-bold tracking-tight text-lg truncate">
          OmniShop
        </span>
      </div>
      <nav className="flex-1 overflow-y-auto py-3 space-y-0.5 px-1.5">
        {navItems.map(({ to, icon: Icon, label }) => (
          <div key={to} className="relative group">
            <NavLink
              to={to}
              aria-label={label}
              title={label}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 text-sm rounded-lg border-l-[3px] transition-colors duration-150 ${
                  isActive
                    ? "bg-brand-50 dark:bg-brand-900/30 text-brand-600 dark:text-brand-300 border-brand-600 dark:border-brand-400 shadow-sm"
                    : "text-gray-600 dark:text-gray-400 border-transparent hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-gray-100"
                }`
              }
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="hidden lg:block truncate">{label}</span>
              {to === "/alerts" && alertsBadge > 0 && (
                <span className="absolute right-1.5 lg:static lg:ml-auto flex items-center justify-center min-w-5 h-5 px-1 rounded-full bg-brand-600 text-white text-[11px] font-semibold">
                  {alertsBadge > 99 ? "99+" : alertsBadge}
                </span>
              )}
            </NavLink>
          </div>
        ))}
      </nav>
    </aside>
  );
}
