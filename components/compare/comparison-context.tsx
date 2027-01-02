import { createContext, useContext } from "react";
import type { ComparisonState } from "@/hooks/use-comparison-items";

export const ComparisonContext = createContext<ComparisonState | null>(null);

export function useComparisonOptional() {
  return useContext(ComparisonContext);
}
