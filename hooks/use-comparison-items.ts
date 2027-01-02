import { useEffect, useRef, useState } from "react";
import {
  MAX_COMPARISON_ITEMS,
  type ComparisonItem,
} from "../lib/product-comparison";

export interface ComparisonStore {
  getComparisonItems: () => Promise<ComparisonItem[]>;
  addComparisonItem: (item: ComparisonItem) => Promise<ComparisonItem[]>;
  removeComparisonItem: (id: string) => Promise<ComparisonItem[]>;
  clearComparisonItems: () => Promise<ComparisonItem[]>;
}

export function useComparisonItems(store: ComparisonStore) {
  const [items, setItems] = useState<ComparisonItem[]>([]);
  const [message, setMessage] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    let active = true;
    void Promise.resolve()
      .then(() => store.getComparisonItems())
      .then((list) => {
        if (active && Array.isArray(list)) setItems(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [store]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  function flash(text: string) {
    setMessage(text);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(""), 2500);
  }
  async function add(item: ComparisonItem) {
    if (items.length >= MAX_COMPARISON_ITEMS) {
      flash(`Compare up to ${MAX_COMPARISON_ITEMS} items. Remove one first.`);
      return;
    }
    try {
      const updated = await store.addComparisonItem(item);
      if (Array.isArray(updated)) setItems(updated);
    } catch {
      flash("Could not update comparison");
    }
  }
  async function remove(id: string) {
    try {
      const updated = await store.removeComparisonItem(id);
      if (Array.isArray(updated)) setItems(updated);
    } catch {
      flash("Could not update comparison");
    }
  }
  async function toggle(item: ComparisonItem) {
    if (items.some((existing) => existing.id === item.id))
      return remove(item.id);
    return add(item);
  }
  async function clear() {
    try {
      const updated = await store.clearComparisonItems();
      setItems(Array.isArray(updated) ? updated : []);
    } catch {
      flash("Could not clear comparison");
    }
  }
  return {
    items,
    selectedIds: new Set(items.map((item) => item.id)),
    message,
    add,
    remove,
    toggle,
    clear,
  };
}

export type ComparisonState = ReturnType<typeof useComparisonItems>;
