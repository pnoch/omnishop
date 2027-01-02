import { useEffect, useState } from "react";
import type { PartsIntent } from "@shared/shopping-query";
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
  addSavedVehicle,
  getRecentVehicleSearches,
  getSavedVehicles,
  recordRecentVehicleSearch,
  removeRecentVehicleSearch,
  removeSavedVehicle,
} from "@/lib/storage";
import {
  recentVehicleSearchLabel,
  savedVehicleLabel,
  vehicleFromValues,
  type RecentVehicleSearch,
  type SavedVehicle,
} from "@/lib/saved-vehicles";
import {
  partFields,
  partQuery,
  type EbaySearchListing,
  type PartMode,
} from "@/shared/ebay-search";
import type { RrrSearchListing } from "@/shared/rrr-search";
import { EbayResultsSection } from "./ebay-results-section";
import { RrrResultsSection } from "./rrr-results-section";
import { WebDiscoveryPanel } from './web-discovery';

export function UsedPartsSearch({
  initial,
  onSubmit,
  onTrack,
  onTrackRrr,
}: {
  initial?: PartsIntent | null;
  onSubmit?:(query:string,intent:PartsIntent)=>void;
  onTrack: (listing: EbaySearchListing) => void;
  onTrackRrr: (listing: RrrSearchListing) => void;
}) {
  const c = useColors();
  const [mode, setMode] = useState<PartMode>(initial?.mode ?? "oem");
  const [values, setValues] = useState<Record<string, string>>(
    initial?.values ?? {},
  );
  const [submitted, setSubmitted] = useState(!!initial&&!onSubmit);
  const [vehicles, setVehicles] = useState<SavedVehicle[]>([]);
  const [recentVehicles, setRecentVehicles] = useState<RecentVehicleSearch[]>(
    [],
  );
  const [vehicleMessage, setVehicleMessage] = useState("");
  useEffect(() => {
    let active = true;
    void Promise.resolve()
      .then(() => getSavedVehicles())
      .then((saved) => {
        if (active && Array.isArray(saved)) setVehicles(saved);
      })
      .catch(() => {});
    void Promise.resolve()
      .then(() => getRecentVehicleSearches())
      .then((saved) => {
        if (active && Array.isArray(saved)) setRecentVehicles(saved);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const vehicleDraft = vehicleFromValues(values);
  const vehicleSaved = !!vehicleDraft && vehicles.some((v) => v.id === vehicleDraft.id);
  const { query, error } = partQuery(mode, values);
  const submit = () => {
    Keyboard.dismiss();
    if (query && mode === "vehicle") {
      void Promise.resolve()
        .then(() => recordRecentVehicleSearch(values))
        .then((saved) => {
          if (Array.isArray(saved)) setRecentVehicles(saved);
        })
        .catch(() => {});
    }
    if(query&&onSubmit)return onSubmit(query,{mode,values});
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
        {submitted && query ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setSubmitted(false)}
            style={{ minHeight: 48, justifyContent: "center" }}
          >
            <Text style={{ color: c.primaryText, fontWeight: "700" }}>
              {query} · Edit search
            </Text>
          </Pressable>
        ) : (
          <>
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
                      backgroundColor:
                        key === mode ? c.primary + "18" : c.surface,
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
            {mode === "vehicle" && vehicles.length > 0 && (
              <View style={{ gap: 6 }}>
                <Text style={{ color: c.foreground }}>Saved vehicles</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {vehicles.map((vehicle) => {
                    const label = savedVehicleLabel(vehicle);
                    return (
                      <View
                        key={vehicle.id}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          maxWidth: "100%",
                          borderWidth: 1,
                          borderColor: c.border,
                          borderRadius: 12,
                          backgroundColor: c.surface,
                        }}
                      >
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Use saved vehicle ${label}`}
                          onPress={() => {
                            setValues({
                              ...values,
                              Year: vehicle.year,
                              Make: vehicle.make,
                              Model: vehicle.model,
                            });
                            setSubmitted(false);
                            setVehicleMessage(`Using ${label}`);
                          }}
                          style={{
                            minHeight: 44,
                            justifyContent: "center",
                            paddingLeft: 12,
                            paddingRight: 6,
                            flexShrink: 1,
                          }}
                        >
                          <Text style={{ color: c.primaryText, fontWeight: "600" }}>
                            {label}
                          </Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Remove saved vehicle ${label}`}
                          onPress={() => {
                            void removeSavedVehicle(vehicle.id).then((saved) => {
                              setVehicles(saved);
                              setVehicleMessage(`${label} removed`);
                            });
                          }}
                          style={{
                            minWidth: 44,
                            minHeight: 44,
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Text style={{ color: c.muted, fontSize: 18 }}>×</Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              </View>
            )}
            {mode === "vehicle" && recentVehicles.length > 0 && (
              <View style={{ gap: 6 }}>
                <Text style={{ color: c.foreground }}>
                  Recent vehicle searches
                </Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {recentVehicles.map((recent) => {
                    const label = recentVehicleSearchLabel(recent);
                    return (
                      <View
                        key={recent.id}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          maxWidth: "100%",
                          borderWidth: 1,
                          borderColor: c.border,
                          borderRadius: 12,
                          backgroundColor: c.surface,
                        }}
                      >
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Use recent search ${label}`}
                          onPress={() => {
                            setValues({
                              ...values,
                              Year: recent.year,
                              Make: recent.make,
                              Model: recent.model,
                              "Part name": recent.partName,
                            });
                            setSubmitted(false);
                            setVehicleMessage(`Using ${label}`);
                          }}
                          style={{
                            minHeight: 44,
                            justifyContent: "center",
                            paddingLeft: 12,
                            paddingRight: 6,
                            flexShrink: 1,
                          }}
                        >
                          <Text
                            style={{ color: c.primaryText, fontWeight: "600" }}
                          >
                            {label}
                          </Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Remove recent search ${label}`}
                          onPress={() => {
                            void Promise.resolve()
                              .then(() => removeRecentVehicleSearch(recent.id))
                              .then((saved) => {
                                setRecentVehicles(saved);
                                setVehicleMessage(`${label} removed`);
                              })
                              .catch(() => {});
                          }}
                          style={{
                            minWidth: 44,
                            minHeight: 44,
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Text style={{ color: c.muted, fontSize: 18 }}>×</Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              </View>
            )}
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
            {submitted && error && (
              <Text accessibilityRole="alert" style={{ color: c.error }}>
                {error}
              </Text>
            )}
            {mode === "vehicle" && vehicleDraft && !vehicleSaved && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Save vehicle"
                onPress={() => {
                  void addSavedVehicle({
                    Year: vehicleDraft.year,
                    Make: vehicleDraft.make,
                    Model: vehicleDraft.model,
                  }).then((saved) => {
                    setVehicles(saved);
                    setVehicleMessage("Vehicle saved for quick reuse");
                  });
                }}
                style={{
                  minHeight: 44,
                  justifyContent: "center",
                  alignItems: "center",
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: c.border,
                }}
              >
                <Text style={{ color: c.primaryText, fontWeight: "600" }}>
                  Save vehicle
                </Text>
              </Pressable>
            )}
            {vehicleMessage !== "" && (
              <Text
                accessibilityLiveRegion="polite"
                style={{ color: c.muted, fontSize: 12 }}
              >
                {vehicleMessage}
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
                backgroundColor: c.primaryText,
              }}
            >
              <Text style={{ fontWeight: "700", color: c.background }}>
                Search used parts
              </Text>
            </Pressable>
          </>
        )}
        <Text style={{ color: c.muted }}>
          Fitment unverified. Confirm the OEM number with the seller. Saved
          prices are updated manually.
        </Text>
      </View>
      {submitted && query && <WebDiscoveryPanel query={`used ${query}`} />}
      {submitted && query && (
        <EbayResultsSection
          key={`${mode}:${query}`}
          query={query}
          usedParts
          partMode={mode}
          onTrack={onTrack}
        />
      )}
      {submitted && query && mode === "vehicle" && (
        <View style={{ marginHorizontal: 16, marginBottom: 16, gap: 4 }}>
          <Text style={{ color: c.muted, fontSize: 12 }}>
            RRR live search accepts exact OEM part numbers. To browse by
            vehicle, choose the year, make and model on RRR, then confirm
            fitment with the dismantler.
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
      {submitted && query && mode === "oem" && (
        <RrrResultsSection partNumber={query} onTrack={onTrackRrr} />
      )}
    </ScrollView>
  );
}
