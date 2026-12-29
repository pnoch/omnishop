import { useState } from "react";
import { Cable, Cpu, Network, Package, Router, Wifi } from "lucide-react";
import { shoppingPhoto } from "../../../../lib/shopping-photos";
import type { CatalogItem } from "../../../../lib/grouped-search";

export function CatalogPhoto({
  product,
  compact = false,
}: {
  product: CatalogItem;
  compact?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const photo = shoppingPhoto(product.id);
  if (photo && !failed)
    return (
      <img
        loading="lazy"
        className="w-full h-full object-contain mix-blend-multiply"
        src={photo}
        alt={product.name}
        onError={() => setFailed(true)}
      />
    );
  const category = product.category;
  const Icon = /switch/i.test(category)
    ? Network
    : /router/i.test(category)
      ? Router
      : /wireless|access point|wi-fi/i.test(category)
        ? Wifi
        : /cable|accessor/i.test(category)
          ? Cable
          : /computer|board|processor/i.test(category)
            ? Cpu
            : Package;
  return (
    <Icon
      aria-hidden
      className="text-gray-500"
      size={compact ? 24 : 64}
      strokeWidth={1.25}
    />
  );
}
