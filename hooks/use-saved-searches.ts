import { useEffect, useRef, useState } from "react";
import type { SavedSearch, SavedSearchInput } from "../lib/saved-searches";

export interface SavedSearchStore {
  getSavedSearches: () => Promise<SavedSearch[]>;
  saveSearch: (input: SavedSearchInput) => Promise<SavedSearch[]>;
  removeSavedSearch: (id: string) => Promise<SavedSearch[]>;
}

export function useSavedSearches(store: SavedSearchStore) {
  const [savedSearches, setSavedSearches] = useState<SavedSearch[]>([]);
  const [message, setMessage] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    let active = true;
    void Promise.resolve()
      .then(() => store.getSavedSearches())
      .then((list) => {
        if (active && Array.isArray(list)) setSavedSearches(list);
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
  async function save(input: SavedSearchInput) {
    try {
      const updated = await store.saveSearch(input);
      if (Array.isArray(updated)) setSavedSearches(updated);
      flash("Search saved");
    } catch {
      flash("Could not save search");
    }
  }
  async function remove(id: string) {
    try {
      const updated = await store.removeSavedSearch(id);
      if (Array.isArray(updated)) setSavedSearches(updated);
      flash("Saved search removed");
    } catch {
      flash("Could not remove saved search");
    }
  }
  return { savedSearches, save, remove, message };
}
