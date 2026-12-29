import { Link, useNavigate } from "react-router";
import { Bell, RefreshCw, Search } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../hooks/use-auth";
import { useWatchlist, useAlerts } from "../hooks/use-storage";
import { countActiveAlerts } from "../../../lib/alert-state";
import { ConnectionBadge } from "../components/ConnectionBadge";
import { useConnection } from "../hooks/use-connection";
import { LoadingSpinner } from "../components/LoadingSpinner";
import { TrendingSection } from "../components/TrendingSection";
import { DropLeaderboard } from "../components/DropLeaderboard";
import { activeProducts } from "../../../lib/acquired";
import { useHomeData } from "../hooks/use-home-data";
import { HomeStats } from "../components/home/HomeStats";
import { RecentActivity } from "../components/home/RecentActivity";
import { HomeWatchlistPreview } from "../components/home/HomeWatchlistPreview";
import { ShoppingShelves } from "../components/home/ShoppingShelves";

const sections = ["For you", "Deals", "Recent", "Saved"] as const;

export function Home() {
  const [section, setSection] = useState<(typeof sections)[number]>("For you");
  const { user } = useAuth();
  const {
    products,
    loading: watchlistLoading,
    refresh: refreshWatchlist,
  } = useWatchlist();
  const {
    alerts,
    loading: alertsLoading,
    refresh: refreshAlerts,
  } = useAlerts();
  const navigate = useNavigate();
  const connection = useConnection();
  const {
    reminderCount,
    displayCurrency,
    loadError,
    refreshing,
    refreshDashboard,
    handleRetry,
    loading,
    recentActivity,
  } = useHomeData({
    products,
    watchlistLoading,
    alertsLoading,
    refreshWatchlist,
    refreshAlerts,
  });

  if (loading)
    return <LoadingSpinner size="large" label="Loading dashboard..." />;

  const inStockCount = activeProducts(products).filter((p) =>
    (p.listings ?? []).some((l) => l.stockStatus === "in_stock"),
  ).length;

  const activeAlerts = countActiveAlerts(alerts);

  return (
    <div className="p-3 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight lg:sr-only">
          OmniShop
        </h1>
        <Link
          to="/search?focus=1"
          className="order-last lg:order-none w-full lg:w-auto lg:flex-1 flex items-center gap-3 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:ring-2 ring-brand-400 px-5 py-3 text-sm"
        >
          <Search className="size-5 shrink-0" /> Search products or model
          numbers
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => void refreshDashboard()}
            disabled={refreshing}
            aria-label="Refresh dashboard"
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
            />
            {refreshing ? "Refreshing" : "Refresh"}
          </button>
          <div className="lg:hidden">
            <ConnectionBadge
              status={connection.status}
              onPress={
                connection.status === "signed-out"
                  ? () => navigate("/settings")
                  : undefined
              }
            />
          </div>
          <Link
            to="/alerts?tab=notifications"
            className="rounded-full bg-gray-100 dark:bg-gray-800 hover:text-brand-500 p-2.5"
            aria-label="Notifications"
          >
            <Bell className="size-5" />
          </Link>
        </div>
      </div>

      {loadError && (
        <div className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 p-4 text-sm text-red-800 dark:text-red-200 flex items-center gap-2">
          <span className="flex-1">
            Couldn&apos;t load dashboard: {loadError}
          </span>
          <button
            onClick={handleRetry}
            className="px-3 py-1.5 rounded-lg bg-red-100 dark:bg-red-800 text-sm font-semibold hover:bg-red-200 dark:hover:bg-red-700 shrink-0"
            aria-label="Retry loading dashboard"
          >
            Retry
          </button>
        </div>
      )}

      <div
        role="group"
        aria-label="Home sections"
        className="flex flex-wrap gap-1 sm:gap-3"
      >
        {sections.map((label) => (
          <button
            key={label}
            aria-pressed={section === label}
            onClick={() => setSection(label)}
            className="rounded-full px-3 sm:px-5 py-2.5 text-sm font-semibold cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-700 aria-pressed:bg-gray-950 aria-pressed:text-white dark:aria-pressed:bg-white dark:aria-pressed:text-gray-950"
          >
            {label}
          </button>
        ))}
      </div>
      {section === "Deals" ? (
        <DropLeaderboard />
      ) : (
        <ShoppingShelves
          key={user?.id ?? "local"}
          section={section}
          products={products}
          currency={displayCurrency}
          showRecent={() => setSection("Recent")}
        />
      )}

      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-bold tracking-tight">Monitoring</h2>
        <Link
          className="text-sm font-semibold text-brand-600 dark:text-brand-300 hover:underline"
          to="/watchlist"
        >
          Watchlist
        </Link>
      </div>
      <HomeStats
        tracked={products.length}
        inStock={inStockCount}
        activeAlerts={activeAlerts}
        reminders={reminderCount}
        onNavigate={navigate}
      />

      {section === "For you" && <TrendingSection />}

      {section === "For you" && products.length > 0 && <DropLeaderboard />}

      {products.length > 0 && (
        <RecentActivity
          items={recentActivity}
          displayCurrency={displayCurrency}
        />
      )}

      {section === "For you" && products.length > 0 && (
        <HomeWatchlistPreview
          products={products}
          displayCurrency={displayCurrency}
        />
      )}
    </div>
  );
}
