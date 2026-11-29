/**
 * Decouples the error boundaries from expo-router.
 *
 * Boundaries are exported from every route module, so importing one must stay
 * cheap: a static (or even dynamic) expo-router import here pulled its HMR and
 * font setup into any unit test that rendered a screen. The app registers the
 * real navigator once in `app/_layout.tsx`; without a registration the
 * fallback's "Go back" simply does nothing, which is safe.
 */
type ErrorNavigator = () => void;

let navigator: ErrorNavigator | null = null;

export function setErrorNavigator(next: ErrorNavigator | null): void {
  navigator = next;
}

/** Returns true when a handler ran (so callers can decide on a fallback). */
export function navigateAfterError(): boolean {
  try {
    navigator?.();
    return navigator !== null;
  } catch {
    return false;
  }
}

export function clearErrorNavigatorForTests(): void {
  navigator = null;
}
