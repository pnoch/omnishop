// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useState } from "react";
import { WatchlistListHeader } from "@/components/watchlist/watchlist-list-header";
import { TabSwitcher, type ActiveTab } from "@/components/alerts/tab-switcher";
import { AlertCard } from "@/components/alerts/alert-card";
import { TriggeredAlertCard } from "@/components/alerts/triggered-alert-card";
import { computeWatchlistSummary } from "@/lib/watchlist-summary";
import { ProductCard } from "@/components/watchlist/product-card";

vi.mock("react-native", async () => ({
  ...await vi.importActual<object>("react-native-web"),
  useWindowDimensions: () => ({width: 320, height: 640}),
}));
vi.mock("expo-haptics", () => ({}));
vi.mock("@/hooks/use-reduce-motion", () => ({useReduceMotion: () => true}));
vi.mock("@/components/price-sparkline", () => ({PriceSparkline: () => null}));
vi.mock("@/lib/listing-utils", () => ({openListingUrl: vi.fn()}));
vi.mock("@/hooks/use-colors", () => ({ useColors: () => ({primary: "#123456", border: "#aaaaaa"}) }));
vi.mock("@/components/ui/icon-symbol", () => ({ IconSymbol: () => null }));
vi.mock("@/components/search/product-image", () => ({ ProductImage: ({productId}: {productId: string}) => <span>{productId}</span> }));
afterEach(cleanup);

it("shows the saved product photo, availability and missing price on narrow screens", () => {
  const onDelete = vi.fn();
  render(<ProductCard product={{id:"p1", name:"Router", modelNumber:"R1", brand:"Test", description:"", category:"Network", addedAt:"2026-01-01", isWatched:true, listings:[]}} onPress={vi.fn()} onDelete={onDelete} onTagPress={vi.fn()} tagDefinitions={{}}/>);
  expect(screen.getByText("p1")).toBeTruthy();
  expect(screen.getByText("No price")).toBeTruthy();
  expect(screen.getByText(/No data/i)).toBeTruthy();
  fireEvent.click(screen.getByLabelText("Delete product"));
  expect(onDelete).toHaveBeenCalledOnce();
});
it("keeps a saved product's starting price visible when availability is unknown", () => {
  render(<ProductCard product={{id:"retail-keychron-wireless-keyboard-1", name:"Keyboard", modelNumber:"retail-keychron-wireless-keyboard-1", brand:"keychron.com", description:"", category:"wireless keyboard", addedAt:"2026-01-01", isWatched:true, listings:[{distributorId:"retail-keychron", productId:"retail-keychron-wireless-keyboard-1", price:59.99, currency:"USD", stockStatus:"unknown", url:"https://www.keychron.com/products/k", lastChecked:"2026-01-01T00:00:00.000Z", priceHistory:[]}]}} displayCurrency="USD" onPress={vi.fn()} onDelete={vi.fn()} onTagPress={vi.fn()} tagDefinitions={{}}/>);
  expect(screen.getByText("$59.99")).toBeTruthy();
  expect(screen.getByText(/No data/i)).toBeTruthy();
  expect(screen.queryByText("No price")).toBeNull();
});

it("shows a saved exact variant delivered estimate from its shipping quote", () => {
  const id = "retail-keychron-wireless-keyboard-1-v555000111222333";
  render(
    <ProductCard
      product={{
        id,
        name: "Wireless Keyboard – Black",
        modelNumber: id,
        brand: "www.keychron.com",
        description: "",
        category: "wireless keyboard",
        addedAt: "2026-01-01",
        isWatched: true,
        retailVariant: { id: "555000111222333", title: "Black" },
        listings: [
          {
            distributorId: "retail-keychron",
            productId: id,
            price: 59.99,
            currency: "USD",
            stockStatus: "in_stock",
            url: "https://www.keychron.com/products/k",
            lastChecked: "2026-01-01T00:00:00.000Z",
            priceHistory: [],
          },
        ],
      }}
      settings={{
        shipToCountry: "TH",
        displayCurrency: "USD",
        parcelEstimates: {
          [JSON.stringify(["TH", "USD", id])]: {
            weight: "",
            quotes: {},
            sellerQuotes: { "retail-keychron:TH": "20" },
          },
        },
      }}
      displayCurrency="USD"
      onPress={vi.fn()}
      onDelete={vi.fn()}
      onTagPress={vi.fn()}
      tagDefinitions={{}}
    />,
  );
  const label = screen.getByText("Exact variant · Est. $79.99 delivered to TH");
  expect(label).toBeTruthy();
  expect(label.style.whiteSpace).not.toBe("nowrap");
  expect(screen.queryByText(/Shipping unknown/)).toBeNull();
});

it("keeps the saved list compact until the shopper opens tools or sorting", () => {
  const plan = vi.fn();
  function Header() {
    const [expanded, setExpanded] = useState(false);
    return <WatchlistListHeader watchlistLength={2} summary={computeWatchlistSummary([], "USD")} displayCurrency="USD"
      statusFilter="all" onStatusToggle={vi.fn()} onViewStats={vi.fn()} onPlanOrder={plan} onSourcing={vi.fn()}
      query="" onQueryChange={vi.fn()} checking={false} checkProgress={null} sortMode="recent" groupMode="off"
      sortMenuOpen={false} onSortModeChange={vi.fn()} onGroupModeChange={vi.fn()} onSortMenuToggle={vi.fn()}
      filtersExpanded={expanded} onToggleFilters={() => setExpanded(!expanded)} activeFilterCount={0}
      filterPanel={expanded ? <span>Filter panel</span> : null} offline={false} queuedCount={0} />;
  }
  render(<Header />);
  expect(screen.queryByText("Basket value")).toBeNull();
  expect(screen.queryByText(/^Sort:/)).toBeNull();
  fireEvent.click(screen.getByText("Tools"));
  fireEvent.click(screen.getByLabelText("Plan order"));
  expect(plan).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByText("Tools"));
  fireEvent.click(screen.getByText("Sort & filter"));
  expect(screen.getByText(/^Sort:/)).toBeTruthy();
  expect(screen.getByText("Filter panel")).toBeTruthy();
});

it("shows a paused alert's product and lets shoppers switch to reminders and rearm history", () => {
  const rearm = vi.fn();
  const alert = {id:"a1", productId:"switch-1", targetPrice:100, currency:"USD", isActive:false, createdAt:"2026-01-01"};
  function Tabs() {
    const [active, setActive] = useState<ActiveTab>("alerts");
    return <><TabSwitcher active={active} counts={{alerts:1, reminders:2, notifications:3}} onChange={setActive}/>
      {active === "alerts" && <><AlertCard alert={alert} productName="Router" onToggle={vi.fn()} onDelete={vi.fn()}/>
      <TriggeredAlertCard alert={{...alert, id:"a2", productId:"switch-2", triggeredAt:"2026-02-01"}} productName="Switch" onRearm={rearm} onDelete={vi.fn()}/></>}
    </>;
  }
  render(<Tabs/>);
  expect(screen.getByText("Paused")).toBeTruthy();
  expect(screen.getByText("switch-1")).toBeTruthy();
  fireEvent.click(screen.getByText("Reminders"));
  expect(screen.queryByText("Paused")).toBeNull();
  fireEvent.click(screen.getByText("Alerts"));
  fireEvent.click(screen.getByText("Watch again"));
  expect(rearm).toHaveBeenCalledWith("a2");
});
