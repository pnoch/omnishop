/**
 * React Native accepts style arrays (`style={[a, b && c]}`); the DOM does not.
 * Tests that mock `react-native` as plain elements must flatten before handing
 * the prop to React DOM, exactly as react-native-web does. jsdom 31 enforces
 * this: assigning the numeric keys of an array to `element.style` throws
 * "'set' on proxy: trap returned falsish for property '0'".
 */
export function flattenStyle(style: unknown): Record<string, unknown> {
  if (!style) return {};
  if (Array.isArray(style)) {
    return Object.assign({}, ...style.map((entry) => flattenStyle(entry)));
  }
  return typeof style === "object" ? (style as Record<string, unknown>) : {};
}
