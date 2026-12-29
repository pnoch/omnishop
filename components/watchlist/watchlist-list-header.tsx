import { useState } from "react";
import { Platform, Text, TouchableOpacity, View } from "react-native";
import * as Haptics from "expo-haptics";
import { useColors } from "@/hooks/use-colors";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { SummaryCard } from "@/components/watchlist/summary-card";
import { SearchBar } from "@/components/watchlist/search-bar";
import { ProgressBar } from "@/components/watchlist/progress-bar";
import { SortGroupBar } from "@/components/watchlist/sort-group-bar";
import type { WatchlistSummary } from "@/lib/watchlist-summary";
import type { StatusFilter } from "@/lib/watchlist-org";
import type { WatchlistGroup, WatchlistSort } from "@/lib/types";

type WatchlistListHeaderProps = {
  actions?: React.ReactNode;
  watchlistLength: number;
  summary: WatchlistSummary;
  displayCurrency: string;
  statusFilter: StatusFilter;
  onStatusToggle: (status: StatusFilter) => void;
  onViewStats: () => void;
  onPlanOrder: () => void;
  onSourcing: () => void;
  query: string;
  onQueryChange: (query: string) => void;
  checking: boolean;
  checkProgress: { current: number; total: number } | null;
  sortMode: WatchlistSort;
  groupMode: WatchlistGroup;
  sortMenuOpen: boolean;
  onSortModeChange: (mode: WatchlistSort) => void;
  onGroupModeChange: (mode: WatchlistGroup) => void;
  onSortMenuToggle: () => void;
  filtersExpanded: boolean;
  onToggleFilters: () => void;
  activeFilterCount: number;
  filterPanel: React.ReactNode;
  offline: boolean;
  queuedCount: number;
};

export function WatchlistListHeader({
  actions,
  watchlistLength,
  summary,
  displayCurrency,
  statusFilter,
  onStatusToggle,
  onViewStats,
  onPlanOrder,
  onSourcing,
  query,
  onQueryChange,
  checking,
  checkProgress,
  sortMode,
  groupMode,
  sortMenuOpen,
  onSortModeChange,
  onGroupModeChange,
  onSortMenuToggle,
  filtersExpanded,
  onToggleFilters,
  activeFilterCount,
  filterPanel,
  offline,
  queuedCount,
}: WatchlistListHeaderProps) {
  const colors = useColors();
  const [toolsOpen, setToolsOpen] = useState(false);
  return (
<View>
{offline && queuedCount > 0 && (
  <View
    style={{
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: colors.warning + "14",
      borderWidth: 1,
      borderColor: colors.warning + "44",
      borderRadius: 16,
      marginHorizontal: 20,
      marginTop: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
    }}
    accessibilityLabel={`Offline — ${queuedCount} edits queued`}
    accessibilityRole="alert"
  >
    <IconSymbol name="wifi.slash" size={16} color={colors.warningText} />
    <Text style={{ color: colors.foreground, fontSize: 13, fontWeight: "600", flex: 1 }}>
      Offline — {queuedCount} edit{queuedCount !== 1 ? "s" : ""} queued
    </Text>
    <Text style={{ color: colors.muted, fontSize: 12 }}>Will sync when back online</Text>
  </View>
)}
{watchlistLength > 0 && (
  <SearchBar query={query} onQueryChange={onQueryChange} />
)}
<ProgressBar progress={checkProgress ? checkProgress.current / checkProgress.total : 0} visible={!!(checking && checkProgress)} />
<View style={{ flexDirection: "row", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
  {watchlistLength > 0 && (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{ expanded: filtersExpanded }}
      accessibilityLabel={activeFilterCount > 0 ? `Filters, ${activeFilterCount} active` : "Filters"}
      onPress={() => {
        if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        setToolsOpen(false);
        onToggleFilters();
      }}
      style={{flexDirection:"row", alignItems:"center", gap:6, minHeight:44, paddingHorizontal:14, borderRadius:24, backgroundColor:colors.foreground}}
    >
      <IconSymbol name="line.3.horizontal.decrease.circle" size={17} color={colors.surface}/>
      <Text style={{fontSize:13, fontWeight:"600", color:colors.surface}}>Sort &amp; filter{activeFilterCount ? ` · ${activeFilterCount}` : ""}</Text>
    </TouchableOpacity>
  )}
  <TouchableOpacity
    accessibilityRole="button"
    accessibilityState={{ expanded: toolsOpen }}
    accessibilityLabel="Watchlist tools"
    onPress={() => {
      if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      if (filtersExpanded) onToggleFilters();
      setToolsOpen(!toolsOpen);
    }}
    style={{flexDirection:"row", alignItems:"center", gap:6, minHeight:44, paddingHorizontal:14, borderRadius:24, backgroundColor:colors.surface, borderWidth:1, borderColor:toolsOpen ? colors.primary : colors.border}}
  >
    <Text style={{fontSize:13, fontWeight:"600", color:colors.foreground}}>Tools</Text>
    <IconSymbol name={toolsOpen ? "chevron.up" : "chevron.down"} size={14} color={colors.muted}/>
  </TouchableOpacity>
</View>
{toolsOpen && actions}
{toolsOpen && watchlistLength > 0 && (
  <SummaryCard
    summary={summary}
    displayCurrency={displayCurrency}
    statusFilter={statusFilter}
    onStatusToggle={onStatusToggle}
    onViewStats={onViewStats}
  />
)}
{toolsOpen && watchlistLength > 0 && (
  <View
    style={{
      flexDirection: "row",
      gap: 8,
      marginBottom: 12,
    }}
  >
    {watchlistLength >= 2 && (
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => {
          if (Platform.OS !== "web")
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onPlanOrder();
        }}
        style={{
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingHorizontal: 14,
          minHeight: 48,
          borderRadius: 14,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
        }}
        accessibilityLabel="Plan order"
        accessibilityRole="button"
        accessibilityHint="Find the cheapest way to buy your watchlist at once"
      >
        <IconSymbol name="cart.fill" size={17} color={colors.primaryText} />
        <Text
          style={{ color: colors.foreground, fontSize: 14, fontWeight: "600" }}
          numberOfLines={1}
        >
          Plan order
        </Text>
      </TouchableOpacity>
    )}
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={() => {
        if (Platform.OS !== "web")
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onSourcing();
      }}
      style={{
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: 14,
        minHeight: 48,
        borderRadius: 14,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
      }}
      accessibilityLabel="Sourcing sheet"
      accessibilityRole="button"
      accessibilityHint="Track buy prices, sell targets, and margin"
    >
      <IconSymbol
        name="dollarsign.circle.fill"
        size={17}
        color={colors.primaryText}
      />
      <Text
        style={{ color: colors.foreground, fontSize: 14, fontWeight: "600" }}
        numberOfLines={1}
      >
        Sourcing
      </Text>
    </TouchableOpacity>
  </View>
)}
{filtersExpanded && watchlistLength > 0 && (
  <SortGroupBar
    sortMode={sortMode}
    groupMode={groupMode}
    sortMenuOpen={sortMenuOpen}
    onSortModeChange={onSortModeChange}
    onGroupModeChange={onGroupModeChange}
    onSortMenuToggle={onSortMenuToggle}
  />
)}
{filterPanel}
    </View>
  );
}
