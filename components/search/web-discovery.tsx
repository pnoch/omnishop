import { Pressable, Text, View } from "react-native";
import { useColors } from "@/hooks/use-colors";
import { useWebDiscovery } from "@/hooks/use-web-discovery";
import { fetchWebDiscovery } from "@/lib/server-marketplace";
import { openListingUrl } from "@/lib/listing-utils";
import { webQuery } from "@/shared/web-discovery";
import { getSettings } from "@/lib/storage";

export function WebDiscoveryPanel({ query }: { query: string }) {
  const text = webQuery(query);
  return text ? <WebSearch key={text} text={text} /> : null;
}

function WebSearch({ text }: { text: string }) {
  const c = useColors();
  const { search, status, links, fallbacks, offers } = useWebDiscovery(
    text,
    fetchWebDiscovery,
    getSettings,
  );
  return (
    <View style={{ marginHorizontal: 16, marginBottom: 8 }}>
      {offers.length > 0 && (
        <Text style={{ color: c.foreground, fontWeight: "700" }}>
          Distributor prices
        </Text>
      )}
      {offers.map((row) => (
        <Pressable
          key={row.url}
          accessibilityRole="link"
          onPress={() => void openListingUrl(row.url)}
          style={{ paddingVertical: 10 }}
        >
          <Text style={{ color: c.primaryText, fontWeight: "700" }}>
            {row.title} ↗
          </Text>
          <Text style={{ color: c.foreground }}>{row.detail}</Text>
          <Text style={{ color: c.muted }}>{row.source}</Text>
        </Pressable>
      ))}
      {!status ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Search the web with Brave"
          onPress={() => void search()}
          style={{
            minHeight: 48,
            justifyContent: "center",
            alignItems: "center",
            borderRadius: 12,
            borderWidth: 1,
            borderColor: c.border,
            backgroundColor: c.surface,
          }}
        >
          <Text style={{ color: c.primaryText, fontWeight: "700" }}>
            Search the web with Brave
          </Text>
        </Pressable>
      ) : (
        <Text accessibilityLiveRegion="polite" style={{ color: c.muted }}>
          {status}
        </Text>
      )}
      {links.map((link) => (
        <Pressable
          key={link.url}
          accessibilityRole="link"
          accessibilityLabel={[link.title, link.host, link.priceLabel]
            .filter(Boolean)
            .join(", ")}
          onPress={() => void openListingUrl(link.url)}
          style={{
            minHeight: 48,
            paddingVertical: 10,
            borderBottomWidth: 1,
            borderColor: c.border,
          }}
        >
          <Text
            style={{ color: c.foreground, fontWeight: "700" }}
            numberOfLines={3}
          >
            {link.title}
          </Text>
          {!!link.priceLabel && (
            <Text style={{ color: c.muted }}>{link.priceLabel}</Text>
          )}
          <Text style={{ color: c.primaryText }}>{link.host} ↗</Text>
        </Pressable>
      ))}
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16 }}>
        {fallbacks.map((link) => (
          <Pressable
            key={link.url}
            accessibilityRole="link"
            accessibilityLabel={`Open ${link.title}`}
            onPress={() => void openListingUrl(link.url)}
            style={{ minHeight: 48, justifyContent: "center" }}
          >
            <Text style={{ color: c.primaryText, fontWeight: "600" }}>
              {link.title} ↗
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
