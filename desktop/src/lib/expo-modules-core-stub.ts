// Desktop build stub for expo-modules-core. Shared modules import native
// helpers only behind Platform.OS === "android"; desktop never calls them.
export function requireNativeModule(_name: string): never {
  throw new Error("native modules are unavailable on desktop");
}

export function requireOptionalNativeModule(_name: string): null {
  return null;
}
