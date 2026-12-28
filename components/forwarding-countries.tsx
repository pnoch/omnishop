import { useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getCountry, searchCountries } from "@shared/countries";
import { useColors } from "@/hooks/use-colors";
import { parseAmount, validForwarders } from "@/lib/delivery-routes";
import type { Forwarder } from "@/lib/types";

type Draft = { country: string; currency: string; flat: string; perKg: string };

export function ForwardingCountries({
  home,
  currency,
  value,
  onSave,
}: {
  home: string;
  currency: string;
  value?: Forwarder[];
  onSave: (next: Forwarder[]) => void | Promise<void>;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const selected = validForwarders(home, value);
  const [draft, setDraft] = useState<Draft[] | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const close = () => {
    if (!saving) setDraft(null);
  };
  const open = () => {
    setQuery("");
    setError("");
    setDraft(
      selected.map((f) => ({
        ...f,
        flat: String(f.flat ?? ""),
        perKg: String(f.perKg ?? ""),
      })),
    );
  };
  const save = async () => {
    if (!draft || saving) return;
    const next: Forwarder[] = [];
    for (const f of draft) {
      const flat = parseAmount(f.flat);
      const perKg = parseAmount(f.perKg);
      if (
        (f.flat.trim() && flat === null) ||
        (f.perKg.trim() && perKg === null)
      ) {
        setError(
          `Check fees for ${getCountry(f.country)?.name}. Enter positive numbers, zero or leave blank.`,
        );
        return;
      }
      next.push({
        country: f.country,
        currency: f.currency,
        flat: flat ?? undefined,
        perKg: perKg ?? undefined,
      });
    }
    setSaving(true);
    try {
      await onSave(next);
      setDraft(null);
    } catch {
      setError("Could not save forwarding countries. Try again.");
    } finally {
      setSaving(false);
    }
  };
  const input = {
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    minHeight: 44,
    color: c.foreground,
    backgroundColor: c.surface,
  };
  const results = searchCountries(query).filter((place) => place.code !== home);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Forwarding countries"
        onPress={open}
        style={{ paddingVertical: 14, minHeight: 48 }}
      >
        <Text style={{ color: c.primaryText, fontWeight: "600" }}>
          Forwarding countries
        </Text>
        <Text style={{ color: c.muted, marginTop: 4 }}>
          {selected.length
            ? selected.map((f) => getCountry(f.country)?.name).join(", ")
            : "Optional · Add warehouse countries and fees"}
        </Text>
      </Pressable>
      {draft && (
        <Modal visible transparent animationType="slide" onRequestClose={close}>
          <KeyboardAvoidingView
            behavior={Platform.OS === "android" ? "height" : "padding"}
            style={{
              flex: 1,
              justifyContent: "flex-end",
              backgroundColor: "rgba(0,0,0,0.5)",
              paddingTop: insets.top,
            }}
          >
            <View
              style={{
                maxHeight: "95%",
                width: "100%",
                maxWidth: 620,
                alignSelf: "center",
                backgroundColor: c.background,
                borderTopLeftRadius: 20,
                borderTopRightRadius: 20,
                padding: 16,
                paddingBottom: Math.max(16, insets.bottom),
                gap: 10,
              }}
            >
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 8 }}
              >
                <Text
                  accessibilityRole="header"
                  style={{
                    color: c.foreground,
                    fontSize: 20,
                    fontWeight: "700",
                  }}
                >
                  Forward to {getCountry(home)?.name}
                </Text>
                <Text style={{ color: c.muted }}>
                  Choose warehouse countries. Enter a flat fee, a rate per kg,
                  or both. Fees add together. Leave both blank to enter a quote
                  on the product page.
                </Text>
                <TextInput
                  accessibilityLabel="Search forwarding countries"
                  placeholder="Search countries"
                  placeholderTextColor={c.muted}
                  style={input}
                  value={query}
                  onChangeText={setQuery}
                />
                {!results.length && (
                  <Text style={{ color: c.muted }}>No countries found</Text>
                )}
                {results.map(({ code, name }) => {
                  const entry = draft.find((f) => f.country === code);
                  return (
                    <View
                      key={code}
                      style={{
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: entry ? c.primary : c.border,
                        backgroundColor: c.surface,
                      }}
                    >
                      <Pressable
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: !!entry }}
                        accessibilityLabel={`Forward via ${name}`}
                        disabled={saving}
                        onPress={() =>
                          setDraft(
                            entry
                              ? draft.filter((f) => f !== entry)
                              : [
                                  ...draft,
                                  {
                                    country: code,
                                    currency,
                                    flat: "",
                                    perKg: "",
                                  },
                                ],
                          )
                        }
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          minHeight: 48,
                          padding: 12,
                          gap: 8,
                        }}
                      >
                        <Text
                          style={{
                            flex: 1,
                            color: c.foreground,
                            fontWeight: "600",
                          }}
                        >
                          {name}
                        </Text>
                        <Text style={{ color: c.primaryText }}>
                          {entry ? "✓ Selected" : code}
                        </Text>
                      </Pressable>
                      {entry && (
                        <View
                          style={{
                            flexDirection: "row",
                            flexWrap: "wrap",
                            gap: 8,
                            paddingHorizontal: 12,
                            paddingBottom: 12,
                          }}
                        >
                          {(["flat", "perKg"] as const).map((field) => {
                            const label =
                              field === "flat" ? "flat fee" : "per kg";
                            return (
                              <View
                                key={field}
                                style={{ flexGrow: 1, flexBasis: 112 }}
                              >
                                <Text
                                  style={{ color: c.muted, marginBottom: 4 }}
                                >
                                  {entry.currency} {label}
                                </Text>
                                <TextInput
                                  style={input}
                                  editable={!saving}
                                  accessibilityLabel={`${name} ${label}`}
                                  keyboardType="decimal-pad"
                                  value={entry[field]}
                                  onChangeText={(text) =>
                                    setDraft(
                                      (prev) =>
                                        prev?.map((f) =>
                                          f.country === code
                                            ? { ...f, [field]: text }
                                            : f,
                                        ) ?? null,
                                    )
                                  }
                                />
                              </View>
                            );
                          })}
                        </View>
                      )}
                    </View>
                  );
                })}
              </ScrollView>
              {!!error && (
                <Text accessibilityRole="alert" style={{ color: c.error }}>
                  {error}
                </Text>
              )}
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
              >
                <Pressable
                  accessibilityRole="button"
                  disabled={saving}
                  onPress={close}
                  style={{ padding: 12 }}
                >
                  <Text style={{ color: c.foreground }}>Cancel</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Save forwarding countries"
                  disabled={saving}
                  onPress={() => void save()}
                  style={{
                    flex: 1,
                    minHeight: 46,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: c.primary,
                    borderRadius: 12,
                  }}
                >
                  <Text style={{ color: "white", fontWeight: "700" }}>
                    Save ({draft.length})
                  </Text>
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      )}
    </>
  );
}
