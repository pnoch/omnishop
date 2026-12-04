import { ScrollView, Text, View } from "react-native";
import type { ReactNode } from "react";
import { router } from "expo-router";
import { useColors } from "@/hooks/use-colors";
import { ScreenContainer } from "@/components/screen-container";
import { PageHeader } from "@/components/ui/page-header";
import { goBackOrHome } from "@/lib/navigation";
import { getSupportEmail } from "@/lib/legal-links";

function Section({
  title,
  children,
  colors,
}: {
  title: string;
  children: ReactNode;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View style={{ marginTop: 20 }}>
      <Text style={{ color: colors.foreground, fontSize: 16, fontWeight: "700" }}>
        {title}
      </Text>
      <Text style={{ color: colors.muted, fontSize: 14, marginTop: 6, lineHeight: 21 }}>
        {children}
      </Text>
    </View>
  );
}

// Public privacy policy. Both the App Store and Play Store require a reachable
// privacy-policy URL, and the Settings screen links here. Keep the content
// accurate: it describes what the app actually stores and sends.
export default function PrivacyPolicyScreen() {
  const colors = useColors();
  const updated = "December 4, 2026";

  return (
    <ScreenContainer>
      <PageHeader title="Privacy Policy" onBack={() => goBackOrHome(router)} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 0, paddingBottom: 60 }}>
        <Text style={{ color: colors.muted, fontSize: 13, marginTop: 4 }}>
          Last updated {updated}
        </Text>

        <Section colors={colors} title="What we store">
          Your watchlist, price alerts, back-order reminders, restock watches, and
          app settings are stored locally on your device. If you create an
          account, they also sync to our server so they are available on your
          other devices.
        </Section>

        <Section colors={colors} title="Account data">
          If you sign in, we store your email address, an optional display name,
          a hashed password (never the password itself), and the devices you have
          signed in from. We use this only to authenticate you and to deliver the
          notifications you asked for.
        </Section>

        <Section colors={colors} title="Notifications">
          Price, restock, reminder, and digest notifications are generated from
          your own watchlist and alert settings. On mobile we register a push
          token with Expo; on the web we store a browser push subscription. You
          can disable notifications at any time in Settings.
        </Section>

        <Section colors={colors} title="Crash reports">
          If the app crashes, it sends the error message, a technical stack
          trace, the screen you were on, and your platform (web, iOS, or
          Android) to our error-reporting service. Identifiers are removed from
          the screen name, and the report contains no account id, no search
          terms, and nothing from your watchlist. We use it only to find and fix
          the crash.
        </Section>

        <Section colors={colors} title="Price data">
          Prices are fetched from public distributor websites. We do not send
          your watchlist or account details to those sites — only the product
          model being looked up.
        </Section>

        <Section colors={colors} title="What we do not do">
          We do not sell your data, and we do not use third-party advertising or
          tracking SDKs. We do not collect your contacts, photos, or precise
          location.
        </Section>

        <Section colors={colors} title="Data retention and deletion">
          You can delete your account and all associated data from Settings →
          Account → Delete Account. If you cannot sign in, email{" "}
          {getSupportEmail()} from the address on the account and we will delete
          it for you. Deleting your account removes your synced watchlist,
          alerts, reminders, settings, device records, and notification history
          from our server, and clears the local copy on the device where you
          delete it.
        </Section>

        <Section colors={colors} title="Contact">
          {`Questions about this policy: ${getSupportEmail()}`}
        </Section>
      </ScrollView>
    </ScreenContainer>
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "@/components/route-error-boundary";
