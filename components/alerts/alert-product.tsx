import { Text, View } from "react-native";
import { ProductImage } from "@/components/search/product-image";
import { useColors } from "@/hooks/use-colors";

export function AlertProduct({ productId, name, children, control }: {
  productId: string;
  name: string;
  children: React.ReactNode;
  control?: React.ReactNode;
}) {
  const colors = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 6 }}>
      <ProductImage productId={productId} size={52} marginRight={10} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ color: colors.foreground, fontWeight: "700", fontSize: 15 }} numberOfLines={2}>
          {name}
        </Text>
        {children}
      </View>
      {control}
    </View>
  );
}
