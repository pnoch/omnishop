import AsyncStorage from "@react-native-async-storage/async-storage";
import type { AppSettings, Collection } from "../types";
import { StorageAdapter, DISTRIBUTOR_BREAKER_KEY } from "./adapter";
import {
  createContext,
  QUARANTINE_INDEX_KEY,
  STORAGE_KEYS,
  type LocalCollection,
} from "./context";
import { createIDBAdapter, isIndexedDBAvailable } from "./idb-adapter";
import { createWatchlistStorage } from "./watchlist";
import { createAlertsStorage } from "./alerts";
import { createRemindersStorage } from "./reminders";
import { createCriterionWatchesStorage } from "./criterion-watches";
import { createSettingsStorage } from "./settings";
import { stripDeviceLocalSettings } from "../settings-privacy";
import { clearSecureLlmKey } from "../llm-key-store";
import { createDigestFxStorage } from "./digest-fx";
import { createFxHistoryStorage } from "./fx-history";
import { RECENT_SEARCHES_KEY } from "../recent-searches";
import {
  addSavedSearch,
  createSavedSearch,
  parseSavedSearches,
  removeSavedSearch as removeSavedSearchEntry,
  SAVED_SEARCHES_KEY,
  type SavedSearch,
  type SavedSearchInput,
} from "../saved-searches";
import {
  addComparisonItem as addComparisonEntry,
  COMPARISON_ITEMS_KEY,
  parseComparisonItems,
  removeComparisonItem as removeComparisonEntry,
  type ComparisonItem,
} from "../product-comparison";
import {
  parseSavedSearchSnapshots,
  removeSnapshot,
  SAVED_SEARCH_SNAPSHOTS_KEY,
  storeSnapshot,
  type SavedSearchSnapshot,
} from "../saved-search-snapshots";
import {
  addRecentVehicleSearch as addRecentVehicleEntry,
  addVehicle,
  parseRecentVehicleSearches,
  parseSavedVehicles,
  RECENT_VEHICLE_SEARCHES_KEY,
  removeRecentVehicleSearch as removeRecentVehicleEntry,
  removeVehicle,
  SAVED_VEHICLES_KEY,
  vehicleFromValues,
  vehicleSearchFromValues,
  type RecentVehicleSearch,
  type SavedVehicle,
  type VehicleSearchValues,
  type VehicleValues,
} from "../saved-vehicles";
import { createSyncMetaStorage } from "./sync-meta";
import { createNotificationsStorage } from "./notifications";
import {
  createDiscoveryStorage,
  createBackgroundTaskStorage,
} from "./discovery";
import { bumpSyncGeneration } from "@/lib/sync-gate";
import { clearExpiredAccount } from "../expired-account";
import {
  FACEBOOK_SEARCH_PREFERENCES_KEY,
  MARKETPLACE_CONNECTIONS_KEY,
} from "../marketplace/connections";

export { DISTRIBUTOR_BREAKER_KEY };
export type { StorageAdapter };

export function createStorage(
  adapter: StorageAdapter,
  opts?: {
    recentProfile?: () => Promise<string>;
    onChange?: (collection: Collection, itemId: string) => void;
    // Cancels a scheduled OS notification. Injected so this module never
    // statically imports expo-notifications (which the server/tests can't
    // load); the default instance supplies the real implementation.
    cancelNotification?: (notificationId: string) => Promise<void>;
    // Cancels every scheduled OS notification. Called when a wipe removes all
    // reminders/watches, whose notifications would otherwise still fire.
    cancelAllNotifications?: () => Promise<void>;
    // Stops the Android foreground service whose persisted setting is wiped.
    stopBackgroundService?: () => Promise<void>;
  },
) {
  const ctx = createContext(adapter);
  const historyKey = "recently_viewed";
  async function recentIds(profile: string): Promise<string[]> {
    const raw = await adapter.getItem(historyKey);
    if (!raw) return [];
    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch {
      return [];
    }
    if (
      !value ||
      typeof value !== "object" ||
      !("profile" in value) ||
      value.profile !== profile ||
      !("ids" in value) ||
      !Array.isArray(value.ids)
    )
      return [];
    return value.ids
      .filter((id): id is string => typeof id === "string" && !!id)
      .slice(0, 12);
  }
  async function getRecentProductIds() {
    return recentIds((await opts?.recentProfile?.()) ?? "guest");
  }
  async function getSavedVehicles(): Promise<SavedVehicle[]> {
    try {
      return parseSavedVehicles(
        await ctx.adapter.getItem(STORAGE_KEYS.SAVED_VEHICLES),
      );
    } catch {
      return [];
    }
  }
  function addSavedVehicle(values: VehicleValues) {
    return ctx.enqueue(STORAGE_KEYS.SAVED_VEHICLES, async () => {
      const vehicle = vehicleFromValues(values);
      const current = await getSavedVehicles();
      if (!vehicle) return current;
      const updated = addVehicle(current, vehicle);
      await ctx.adapter.setItem(
        STORAGE_KEYS.SAVED_VEHICLES,
        JSON.stringify(updated),
      );
      return updated;
    });
  }
  function removeSavedVehicle(id: string) {
    return ctx.enqueue(STORAGE_KEYS.SAVED_VEHICLES, async () => {
      const updated = removeVehicle(await getSavedVehicles(), id);
      await ctx.adapter.setItem(
        STORAGE_KEYS.SAVED_VEHICLES,
        JSON.stringify(updated),
      );
      return updated;
    });
  }
  async function getRecentVehicleSearches(): Promise<RecentVehicleSearch[]> {
    try {
      return parseRecentVehicleSearches(
        await ctx.adapter.getItem(STORAGE_KEYS.RECENT_VEHICLE_SEARCHES),
      );
    } catch {
      return [];
    }
  }
  function recordRecentVehicleSearch(values: VehicleSearchValues) {
    return ctx.enqueue(STORAGE_KEYS.RECENT_VEHICLE_SEARCHES, async () => {
      const entry = vehicleSearchFromValues(values);
      const current = await getRecentVehicleSearches();
      if (!entry) return current;
      const updated = addRecentVehicleEntry(current, entry);
      await ctx.adapter.setItem(
        STORAGE_KEYS.RECENT_VEHICLE_SEARCHES,
        JSON.stringify(updated),
      );
      return updated;
    });
  }
  function removeRecentVehicleSearch(id: string) {
    return ctx.enqueue(STORAGE_KEYS.RECENT_VEHICLE_SEARCHES, async () => {
      const updated = removeRecentVehicleEntry(
        await getRecentVehicleSearches(),
        id,
      );
      await ctx.adapter.setItem(
        STORAGE_KEYS.RECENT_VEHICLE_SEARCHES,
        JSON.stringify(updated),
      );
      return updated;
    });
  }
  async function getSavedSearches(): Promise<SavedSearch[]> {
    try {
      return parseSavedSearches(
        await ctx.adapter.getItem(STORAGE_KEYS.SAVED_SEARCHES),
      );
    } catch {
      return [];
    }
  }
  function saveSearch(input: SavedSearchInput) {
    return ctx.enqueue(STORAGE_KEYS.SAVED_SEARCHES, async () => {
      const current = await getSavedSearches();
      const entry = createSavedSearch(input);
      if (!entry) return current;
      const updated = addSavedSearch(current, entry);
      await ctx.adapter.setItem(
        STORAGE_KEYS.SAVED_SEARCHES,
        JSON.stringify(updated),
      );
      return updated;
    });
  }
  function removeSavedSearch(id: string) {
    return ctx.enqueue(STORAGE_KEYS.SAVED_SEARCHES, async () => {
      const updated = removeSavedSearchEntry(await getSavedSearches(), id);
      await ctx.adapter.setItem(
        STORAGE_KEYS.SAVED_SEARCHES,
        JSON.stringify(updated),
      );
      return updated;
    });
  }
  async function getComparisonItems(): Promise<ComparisonItem[]> {
    try {
      return parseComparisonItems(
        await ctx.adapter.getItem(STORAGE_KEYS.COMPARISON_ITEMS),
      );
    } catch {
      return [];
    }
  }
  function addComparisonItem(item: ComparisonItem) {
    return ctx.enqueue(STORAGE_KEYS.COMPARISON_ITEMS, async () => {
      const updated = addComparisonEntry(await getComparisonItems(), item);
      await ctx.adapter.setItem(
        STORAGE_KEYS.COMPARISON_ITEMS,
        JSON.stringify(updated),
      );
      return updated;
    });
  }
  function removeComparisonItem(id: string) {
    return ctx.enqueue(STORAGE_KEYS.COMPARISON_ITEMS, async () => {
      const updated = removeComparisonEntry(await getComparisonItems(), id);
      await ctx.adapter.setItem(
        STORAGE_KEYS.COMPARISON_ITEMS,
        JSON.stringify(updated),
      );
      return updated;
    });
  }
  function clearComparisonItems() {
    return ctx.enqueue(STORAGE_KEYS.COMPARISON_ITEMS, async () => {
      await ctx.adapter.removeItem(STORAGE_KEYS.COMPARISON_ITEMS);
      return [] as ComparisonItem[];
    });
  }
  async function readSnapshots() {
    try {
      return parseSavedSearchSnapshots(
        await ctx.adapter.getItem(STORAGE_KEYS.SAVED_SEARCH_SNAPSHOTS),
      );
    } catch {
      return {};
    }
  }
  async function getSavedSearchSnapshot(id: string) {
    const snapshots = await readSnapshots();
    return snapshots[id] ?? null;
  }
  function saveSavedSearchSnapshot(snapshot: SavedSearchSnapshot) {
    return ctx.enqueue(STORAGE_KEYS.SAVED_SEARCH_SNAPSHOTS, async () => {
      const updated = storeSnapshot(await readSnapshots(), snapshot);
      await ctx.adapter.setItem(
        STORAGE_KEYS.SAVED_SEARCH_SNAPSHOTS,
        JSON.stringify(updated),
      );
      return snapshot;
    });
  }
  function removeSavedSearchSnapshot(id: string) {
    return ctx.enqueue(STORAGE_KEYS.SAVED_SEARCH_SNAPSHOTS, async () => {
      const updated = removeSnapshot(await readSnapshots(), id);
      await ctx.adapter.setItem(
        STORAGE_KEYS.SAVED_SEARCH_SNAPSHOTS,
        JSON.stringify(updated),
      );
    });
  }
  function recordRecentProduct(id: string) {
    return ctx.enqueue(historyKey, async () => {
      if (!id) return;
      const profile = (await opts?.recentProfile?.()) ?? "guest";
      const previous = await recentIds(profile);
      const ids = [id, ...previous.filter((item) => item !== id)].slice(0, 12);
      await adapter.setItem(historyKey, JSON.stringify({ profile, ids }));
    });
  }
  ctx.setOnChange(opts?.onChange ?? null);
  const cancelNotification = opts?.cancelNotification ?? (async () => {});
  const cancelAllNotifications =
    opts?.cancelAllNotifications ?? (async () => {});
  const stopBackgroundService = opts?.stopBackgroundService ?? (async () => {});

  const watchlist = createWatchlistStorage(ctx);
  const alertsStorage = createAlertsStorage(ctx);
  const remindersStorage = createRemindersStorage(ctx);
  const criterionWatchesStorage = createCriterionWatchesStorage(ctx);

  // ─── Clear All Data ─────────────────────────────────────────────────────────

  async function removeCollections(scope: "account" | "all"): Promise<void> {
    bumpSyncGeneration();
    // Drain existing writes and block new ones until removal settles, even
    // when the adapter fails partway through a wipe.
    ctx.setClearing(true);
    try {
      await ctx.drainQueues();
      await cancelAllNotifications().catch(() => {});
      if (scope === "all") await stopBackgroundService().catch(() => {});
      await clearSecureLlmKey();
      await ctx.adapter.multiRemove([
        STORAGE_KEYS.WATCHLIST,
        STORAGE_KEYS.ALERTS,
        STORAGE_KEYS.REMINDERS,
        STORAGE_KEYS.STOCK_WATCHES,
        STORAGE_KEYS.CRITERION_WATCHES,
        STORAGE_KEYS.SYNC_META,
        STORAGE_KEYS.DISPLAYED_EVENT_IDS,
        STORAGE_KEYS.NOTIFICATION_HISTORY,
        STORAGE_KEYS.PENDING_HEALTH_EVENTS,
        STORAGE_KEYS.DISCOVERED_PRODUCTS,
        STORAGE_KEYS.DISCOVERED_DISTRIBUTORS,
        "distributor_health",
        "distributor_health_history",
        historyKey,
        // Search terms are user activity like recently_viewed; leaving them meant
        // the next account on the device still saw the previous one's queries.
        RECENT_SEARCHES_KEY,
        SAVED_VEHICLES_KEY,
        RECENT_VEHICLE_SEARCHES_KEY,
        SAVED_SEARCHES_KEY,
        COMPARISON_ITEMS_KEY,
        SAVED_SEARCH_SNAPSHOTS_KEY,
        // Legacy error-boundary breadcrumbs: older builds wrote these (never
        // read) and they embed user data, so keep removing pre-existing copies.
        "last_error",
        "last_route_error",
        "distributor_watches",
        "triggered_alert_history",
        "product_notes",
        "price_digest_snapshot",
        DISTRIBUTOR_BREAKER_KEY,
        // Quarantined corrupt payloads hold raw user data and must not outlive the
        // account on a shared device.
        ...(await ctx.listQuarantinedKeys()),
        QUARANTINE_INDEX_KEY,
        ...(scope === "all"
          ? [
              STORAGE_KEYS.SETTINGS,
              STORAGE_KEYS.FX_RATES,
              STORAGE_KEYS.FX_RATE_HISTORY,
              "has_seen_onboarding",
              STORAGE_KEYS.BACKGROUND_TASK_INTERVAL,
              STORAGE_KEYS.LAST_BACKGROUND_RUN,
              STORAGE_KEYS.LAST_SEEN_AT,
              MARKETPLACE_CONNECTIONS_KEY,
              FACEBOOK_SEARCH_PREFERENCES_KEY,
            ]
          : []),
      ]);
    } finally {
      ctx.setClearing(false);
    }
  }

  async function scrubCredentials(): Promise<void> {
    // Settings are preserved as device preferences, but account credentials are
    // not preferences: left in place, the next account on this shared device
    // could reveal the BYO-LLM key (billing the previous user's provider) or
    // post to the previous user's Discord/Slack webhook. Reset the device-scoped
    // LLM config and the webhook URL so the next user starts clean.
    const settingsStorage = createSettingsStorage(ctx, watchlist);
    const preserved = await settingsStorage.getSettings();
    let cleaned: AppSettings | null = null;
    const hasLlmCredential =
      Boolean(preserved?.llmApiKey) ||
      (preserved?.llmProvider != null && preserved.llmProvider !== "forge");
    if (hasLlmCredential) {
      cleaned = stripDeviceLocalSettings(preserved);
      cleaned.llmProvider = "forge";
      delete cleaned.llmModel;
      delete cleaned.llmOllamaUrl;
    }
    if (preserved?.alertWebhookUrl || preserved?.webhookAlerts) {
      cleaned = cleaned ?? { ...preserved };
      delete cleaned.alertWebhookUrl;
      cleaned.webhookAlerts = false;
    }
    // Silent: this is a local credential scrub, not a user edit. Notifying
    // would mark settings dirty while signed out and push the previous
    // account's preferences into the next account on this device.
    if (cleaned) await settingsStorage.saveSettings(cleaned, { silent: true });
  }

  async function clearAccountData(): Promise<void> {
    try {
      await removeCollections("account");
    } finally {
      try {
        await scrubCredentials();
      } catch (error) {
        ctx.notifyLocal("settings", "reset-failed");
        throw error;
      }
      ctx.notifyLocal("settings", "reset");
    }
    await clearExpiredAccount();
  }

  async function clearAllData(): Promise<void> {
    await removeCollections("all");
    ctx.notifyLocal("settings", "reset");
    await clearExpiredAccount();
  }

  // Removing a product must also remove everything scoped to it: an alert,
  // reminder, or stock watch for a product no longer on the watchlist can never
  // fire (price-check/restock skip products they cannot find) and rendered as a
  // stale row with a misleading count. Cascading here (rather than at each call
  // site) covers every removal path.
  async function removeFromWatchlist(productId: string): Promise<void> {
    await watchlist.removeFromWatchlist(productId);
    const alerts = await alertsStorage.getAlerts();
    for (const alert of alerts.filter((a) => a.productId === productId)) {
      await alertsStorage.removeAlert(alert.id);
    }
    // Reminders/watches carry a scheduled OS notification id. Removing the row
    // without cancelling the notification leaves it scheduled, so it still
    // fires with no corresponding reminder. The canceller is injected (see
    // createStorage) so this module never imports expo-notifications.
    const reminders = await remindersStorage.getBackOrderReminders();
    for (const reminder of reminders.filter((r) => r.productId === productId)) {
      if (reminder.notificationId) {
        await cancelNotification(reminder.notificationId).catch(() => {});
      }
      await remindersStorage.removeBackOrderReminder(reminder.id);
    }
    const watches = await remindersStorage.getStockWatches();
    for (const watch of watches.filter((w) => w.productId === productId)) {
      if (watch.notificationId) {
        await cancelNotification(watch.notificationId).catch(() => {});
      }
      await remindersStorage.removeStockWatch(watch.id);
    }
  }

  // Remove a single reminder/watch by id, cancelling its scheduled
  // notification first. Used by the sync tombstone path, which removes by id
  // (not by product) and would otherwise leave the notification scheduled.
  async function removeReminderById(id: string): Promise<void> {
    const reminder = (await remindersStorage.getBackOrderReminders()).find(
      (r) => r.id === id,
    );
    if (reminder?.notificationId) {
      await cancelNotification(reminder.notificationId).catch(() => {});
    }
    await remindersStorage.removeBackOrderReminder(id);
  }

  async function removeStockWatchById(id: string): Promise<void> {
    const watch = (await remindersStorage.getStockWatches()).find(
      (w) => w.id === id,
    );
    if (watch?.notificationId) {
      await cancelNotification(watch.notificationId).catch(() => {});
    }
    await remindersStorage.removeStockWatch(id);
  }

  return {
    ...watchlist,
    getRecentProductIds,
    recordRecentProduct,
    getSavedVehicles,
    addSavedVehicle,
    removeSavedVehicle,
    getRecentVehicleSearches,
    recordRecentVehicleSearch,
    removeRecentVehicleSearch,
    getSavedSearches,
    saveSearch,
    removeSavedSearch,
    getComparisonItems,
    addComparisonItem,
    removeComparisonItem,
    clearComparisonItems,
    getSavedSearchSnapshot,
    saveSavedSearchSnapshot,
    removeSavedSearchSnapshot,
    ...alertsStorage,
    ...remindersStorage,
    ...criterionWatchesStorage,
    ...createSettingsStorage(ctx, watchlist),
    ...createDigestFxStorage(ctx),
    ...createFxHistoryStorage(ctx),
    ...createSyncMetaStorage(ctx),
    ...createNotificationsStorage(ctx),
    ...createDiscoveryStorage(ctx),
    ...createBackgroundTaskStorage(ctx),
    removeFromWatchlist,
    removeReminderById,
    removeStockWatchById,
    setOnChange: ctx.setOnChange,
    // Additive observer: unlike setOnChange (single handler owned by the sync
    // engine) this can be used by several consumers, e.g. the tab badge.
    subscribeToStorageChanges: (
      fn: (collection: LocalCollection, itemId: string) => void,
    ) => {
      ctx.addChangeListener(fn);
      return () => ctx.removeChangeListener(fn);
    },
    setChangeSuppressed: ctx.setChangeSuppressed,
    notifyLocal: ctx.notifyLocal,
    clearAllData,
    clearAccountData,
  };
}

export type Storage = ReturnType<typeof createStorage>;
// (kept as a type-only alias; see tests/price-check-budget-preserve.test.ts)

// ─── Default instance (mobile / AsyncStorage) ──────────────────────────────────
// Preserves backward-compatible named exports so existing imports work unchanged.
// On web we prefer IndexedDB (via idb-adapter) to avoid the 5 MB localStorage quota.
// 50×25×90 pts (~112k points) would exceed localStorage; capped to maxHistoryPerProduct
// and spilled to IDB when available (AsyncStorage on web is localStorage-backed).

export function getDefaultAdapter(): StorageAdapter {
  if (isIndexedDBAvailable()) {
    try {
      // isIndexedDBAvailable already checks window + indexedDB, so this is web with IDB
      return createIDBAdapter();
    } catch {
      // fall through to AsyncStorage
    }
  }
  return AsyncStorage;
}

export const defaultStorage = createStorage(getDefaultAdapter(), {
  recentProfile: async () => {
    const { getUserInfo } = await import("../_core/auth");
    const user = await getUserInfo();
    return user ? `account:${user.id}` : "guest";
  },
  // Lazy so expo-notifications is only pulled in when a reminder/watch with a
  // scheduled notification is actually removed (keeps it out of server/tests).
  cancelNotification: async (notificationId) => {
    const { cancelNotification } = await import("../notifications");
    await cancelNotification(notificationId);
  },
  cancelAllNotifications: async () => {
    const { cancelAllNotifications } = await import("../notifications");
    await cancelAllNotifications();
  },
  stopBackgroundService: async () => {
    const { disableBackgroundService } = await import("../background-service");
    await disableBackgroundService();
  },
});

// ─── Watchlist ───────────────────────────────────────────────────────────
export const {
  getRecentProductIds,
  recordRecentProduct,
  getSavedVehicles,
  addSavedVehicle,
  removeSavedVehicle,
  getRecentVehicleSearches,
  recordRecentVehicleSearch,
  removeRecentVehicleSearch,
  getSavedSearches,
  saveSearch,
  removeSavedSearch,
  getComparisonItems,
  addComparisonItem,
  removeComparisonItem,
  clearComparisonItems,
  getSavedSearchSnapshot,
  saveSavedSearchSnapshot,
  removeSavedSearchSnapshot,
  getWatchlist,
  saveWatchlist,
  updateWatchlist,
  addToWatchlist,
  removeFromWatchlist,
  updateProductDetails,
  updateProductSourcing,
  updateProductAcquired,
  updateProductListings,
  updateManualMarketplacePrice,
  updateMarketplaceStatus,
  refreshWatchlistPrices,
} = defaultStorage;
// ─── Alerts ──────────────────────────────────────────────────────────────
export const {
  getAlerts,
  saveAlerts,
  updateAlerts,
  addAlert,
  removeAlert,
  toggleAlert,
  snoozeAlert,
  updateAlert,
  rearmAlert,
  deactivateAlert,
} = defaultStorage;
// ─── Reminders ───────────────────────────────────────────────────────────
export const {
  getBackOrderReminders,
  saveBackOrderReminders,
  updateReminders,
  addBackOrderReminder,
  removeBackOrderReminder,
  getStockWatches,
  saveStockWatches,
  updateStockWatches,
  addStockWatch,
  removeStockWatch,
  updateStockWatchStatus,
  updateStockWatchStatuses,
} = defaultStorage;
// ─── Criterion Watches ────────────────────────────────────────────────────
export const {
  getCriterionWatches,
  addCriterionWatch,
  removeCriterionWatch,
  updateCriterionWatches,
} = defaultStorage;
// ─── Settings / Meta ─────────────────────────────────────────────────────
export const {
  getSettings,
  saveSettings,
  updateSettings,
  getTagDefinitions,
  saveTagDefinitions,
  setProductTags,
  addTagsToProducts,
  createTag,
  renameTag,
  setTagColor,
  deleteTag,
  getPriceDigestSnapshot,
  savePriceDigestSnapshot,
  getFxRates,
  saveFxRates,
  getFxHistory,
  saveFxHistory,
  getSyncMeta,
  saveSyncMeta,
  setItemSyncMeta,
  markItemDeleted,
  clearItemSyncMeta,
  getDisplayedEventIds,
  recordDisplayedEventId,
  getNotificationHistory,
  recordNotificationEvent,
  claimNotificationEvent,
  markNotificationRead,
  markAllNotificationsRead,
  getUnreadNotificationCount,
  getPendingHealthEvents,
  savePendingHealthEvents,
  clearPendingHealthEvents,
  setOnChange,
  subscribeToStorageChanges,
  setChangeSuppressed,
  clearAllData,
  clearAccountData,
} = defaultStorage;
// ─── Discovery ─────────────────────────────────────────────────────────
export const {
  getDiscoveredProducts,
  saveDiscoveredProducts,
  addDiscoveredProduct,
  getDiscoveredDistributors,
  saveDiscoveredDistributors,
  addDiscoveredDistributor,
} = defaultStorage;
// ─── Background tasks ──────────────────────────────────────────────────
export const {
  getBackgroundTaskInterval,
  saveBackgroundTaskInterval,
  getLastBackgroundRun,
  setLastBackgroundRun,
  getLastSeenAt,
  setLastSeenAt,
} = defaultStorage;
