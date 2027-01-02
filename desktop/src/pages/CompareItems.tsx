import { useNavigate } from "react-router";
import { ComparisonItemsView } from "../components/compare/ComparisonItemsView";
import { useComparisonItems } from "../../../hooks/use-comparison-items";
import { storage } from "../storage";

const comparisonStore = {
  getComparisonItems: () => storage.getComparisonItems(),
  addComparisonItem: (item: Parameters<typeof storage.addComparisonItem>[0]) =>
    storage.addComparisonItem(item),
  removeComparisonItem: (id: string) => storage.removeComparisonItem(id),
  clearComparisonItems: () => storage.clearComparisonItems(),
};

export function CompareItems() {
  const navigate = useNavigate();
  const comparison = useComparisonItems(comparisonStore);
  return (
    <ComparisonItemsView
      items={comparison.items}
      message={comparison.message}
      onRemove={(id) => void comparison.remove(id)}
      onClear={() => void comparison.clear()}
      onBack={() => navigate(-1)}
    />
  );
}
