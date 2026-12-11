import { Platform, useWindowDimensions, View, type ViewProps } from "react-native";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";

import { cn } from "@/lib/utils";

export interface ScreenContainerProps extends ViewProps {
  /**
   * SafeArea edges to apply. Defaults to ["top", "left", "right"].
   * Bottom is typically handled by Tab Bar.
   */
  edges?: Edge[];
  /**
   * Tailwind className for the content area.
   */
  className?: string;
  /**
   * Additional className for the outer container (background layer).
   */
  containerClassName?: string;
  /**
   * Additional className for the SafeAreaView (content layer).
   */
  safeAreaClassName?: string;
}

/**
 * A container component that properly handles SafeArea and background colors.
 *
 * The outer View extends to full screen (including status bar area) with the background color,
 * while the inner SafeAreaView ensures content is within safe bounds.
 *
 * Usage:
 * ```tsx
 * <ScreenContainer className="p-4">
 *   <Text className="text-2xl font-bold text-foreground">
 *     Welcome
 *   </Text>
 * </ScreenContainer>
 * ```
 */
export function ScreenContainer({
  children,
  edges = ["top", "left", "right"],
  className,
  containerClassName,
  safeAreaClassName,
  style,
  ...props
}: ScreenContainerProps) {
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === "web" && width >= 900;
  // 600-899 keeps the bottom tabs, so a full-width phone layout stretched a
  // 768px tablet. Centre it at a readable width instead.
  const isTabletWeb = Platform.OS === "web" && width >= 600 && width < 900;

  return (
    <View
      className={cn("flex-1", "bg-background", containerClassName)}
      style={style}
      {...props}
    >
      <SafeAreaView edges={edges} className={cn("flex-1", safeAreaClassName)}>
        <View
          className={cn("flex-1", className)}
          style={
            isWideWeb
              ? { width: "100%", maxWidth: 1080, alignSelf: "center" }
              : isTabletWeb
                ? { width: "100%", maxWidth: 720, alignSelf: "center" }
                : undefined
          }
        >
          {children}
        </View>
      </SafeAreaView>
    </View>
  );
}
