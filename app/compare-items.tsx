import { useRouter } from "expo-router";
import { ScreenContainer } from "@/components/screen-container";
import { ComparisonItemsView } from "@/components/compare/comparison-items-view";
import { useComparisonItems } from "@/hooks/use-comparison-items";
import {
  addComparisonItem,
  clearComparisonItems,
  getComparisonItems,
  removeComparisonItem,
} from "@/lib/storage";
import { goBackOrHome } from "@/lib/navigation";

const comparisonStore = {
  getComparisonItems,
  addComparisonItem,
  removeComparisonItem,
  clearComparisonItems,
};

export default function CompareItemsScreen() {
  const router = useRouter();
  const comparison = useComparisonItems(comparisonStore);
  return (
    <ScreenContainer>
      <ComparisonItemsView
        items={comparison.items}
        message={comparison.message}
        onRemove={(id) => void comparison.remove(id)}
        onClear={() => void comparison.clear()}
        onBack={() => goBackOrHome(router)}
      />
    </ScreenContainer>
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "@/components/route-error-boundary";
