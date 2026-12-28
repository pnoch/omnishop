import { useState } from "react";
import {
  Keyboard,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useColors } from "@/hooks/use-colors";
import { openListingUrl } from "@/lib/listing-utils";
import {
  partFields,
  partQuery,
  usedPartsUrl,
  type EbaySearchListing,
  type PartMode,
} from "@/shared/ebay-search";
import type { RrrSearchListing } from "@/shared/rrr-search";
import { EbayResultsSection } from "./ebay-results-section";
import { RrrResultsSection } from "./rrr-results-section";

export function UsedPartsSearch({
  onTrack,
  onTrackRrr,
}: {
  onTrack: (listing: EbaySearchListing) => void;
  onTrackRrr: (listing: RrrSearchListing) => void;
}) {
  const c = useColors();
  const [mode, setMode] = useState<PartMode>("oem");
  const [values, setValues] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const { query, error } = partQuery(mode, values);
  const submit = () => {
    Keyboard.dismiss();
    setSubmitted(true);
  };
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingBottom: 48 }}
    >
      <View style={{ margin: 16, marginTop: 4, gap: 10 }}>
        <Text style={{ color: c.foreground, fontSize: 21, fontWeight: "700" }}>
          Used car parts
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {(["oem", "vehicle"] as const).map((key) => {
            const label = key === "oem" ? "By part number" : "By vehicle";
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected: key === mode }}
                onPress={() => {
                  setMode(key);
                  setSubmitted(false);
                }}
                style={{
                  minHeight: 44,
                  paddingHorizontal: 12,
                  justifyContent: "center",
                  borderWidth: 1,
                  borderRadius: 12,
                  borderColor: key === mode ? c.primary : c.border,
                  backgroundColor: key === mode ? c.primary + "18" : c.surface,
                }}
              >
                <Text
                  style={{
                    color: key === mode ? c.primaryText : c.foreground,
                    fontWeight: "600",
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {partFields[mode].map((key) => (
          <View key={key} style={{ gap: 4 }}>
            <Text style={{ color: c.foreground }}>{key}</Text>
            <TextInput
              accessibilityLabel={key}
              value={values[key] ?? ""}
              onChangeText={(text) => {
                setValues({ ...values, [key]: text });
                setSubmitted(false);
              }}
              keyboardType={key === "Year" ? "number-pad" : "default"}
              autoCorrect={false}
              onSubmitEditing={submit}
              style={{
                borderWidth: 1,
                borderColor: c.border,
                color: c.foreground,
                backgroundColor: c.surface,
                borderRadius: 10,
                paddingHorizontal: 12,
                minHeight: 46,
              }}
            />
          </View>
        ))}
        <Text style={{ color: c.muted }}>
          Fitment unverified. Confirm the OEM number, trim, side and condition
          with the seller. Saved prices are updated manually.
        </Text>
        {submitted && error && (
          <Text accessibilityRole="alert" style={{ color: c.error }}>
            {error}
          </Text>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Search used parts"
          onPress={submit}
          style={{
            minHeight: 46,
            justifyContent: "center",
            alignItems: "center",
            borderRadius: 12,
            backgroundColor: c.primary + "20",
          }}
        >
          <Text style={{ fontWeight: "700", color: c.primaryText }}>
            Search used parts
          </Text>
        </Pressable>
        {submitted && query && (
          <>
            <Text style={{ color: c.foreground, fontWeight: "600" }}>
              Used parts: {query}
            </Text>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel="Open used parts on eBay"
              onPress={() => void openListingUrl(usedPartsUrl(query))}
              style={{ minHeight: 44, justifyContent: "center" }}
            >
              <Text style={{ color: c.primaryText }}>
                Open used parts on eBay ↗
              </Text>
            </Pressable>
          </>
        )}
      </View>
      {submitted && query && mode === "vehicle" && (
        <View style={{ marginHorizontal: 16, marginBottom: 16, gap: 4 }}>
          <Text style={{ color: c.muted, fontSize: 12 }}>
            RRR live search uses exact OEM part numbers. For vehicle searches,
            open RRR and choose your vehicle there, or use the eBay results
            below.
          </Text>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Open RRR by vehicle"
            onPress={() => void openListingUrl("https://rrr.lt/en")}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text style={{ color: c.primaryText }}>Open RRR by vehicle ↗</Text>
          </Pressable>
        </View>
      )}
      {submitted && query && (
        <EbayResultsSection
          key={`${mode}:${query}`}
          query={query}
          usedParts
          onTrack={onTrack}
        />
      )}
      {submitted && query && mode === "oem" && (
        <RrrResultsSection partNumber={query} onTrack={onTrackRrr} />
      )}
    </ScrollView>
  );
}
