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
  const updated = "December 31, 2026";

  return (
    <ScreenContainer>
      <PageHeader title="Privacy Policy" onBack={() => goBackOrHome(router)} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 0, paddingBottom: 60 }}>
        <Text style={{ color: colors.muted, fontSize: 13, marginTop: 4 }}>
          Last updated {updated}
        </Text>

        <Section colors={colors} title="What we store">
          Your watchlist, price alerts, back-order reminders, restock watches,
          app settings, recent searches, saved searches, saved-search result
          baselines, comparison items and recently viewed product IDs are
          stored locally on your device. If you create an account, your
          watchlist, alerts, reminders and settings also sync to our server so
          they are available on your other devices. Recent searches, saved
          searches, their result baselines, comparison items and recently
          viewed products stay local, are separated by account, and are never
          synced.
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
          Android) to our server. When error reporting is configured, our
          server forwards it to our error-reporting service. Identifiers are
          removed from the screen name, and the report contains no account id,
          no search terms, and nothing from your watchlist. We use it only to
          find and fix the crash.
        </Section>

        <Section colors={colors} title="AI features">
          AI discovery and insights are optional. If you configure your own
          provider, the API key is stored on this device (in secure storage
          where available) and sent with your request to that provider; we do
          not store it on our server. The product or search text you submit,
          plus product details needed for the answer, are sent to the provider
          you chose or to our configured AI service. Do not paste your
          watchlist, email, or other personal details into a prompt.
        </Section>

        <Section colors={colors} title="Store discovery and used-parts search">
          When your search matches one of our supported direct-store
          categories or known models, our server sends only that fixed category
          or model phrase to the allowlisted storefront, not your full search
          text. Your full query is matched locally. If you save a direct-store
          product, its public
          product page and variant identity are used to check price, stock,
          photos and product weight when the storefront provides it. When you
          use used-parts search or open eBay or RRR results,
          your search query, OEM number or vehicle details are sent to eBay or
          RRR to return listings. For eBay shipping estimates, your chosen
          delivery country is also sent to eBay. Vehicles you save and recent
          vehicle searches are kept on your device and are only sent when you
          choose to search with them. Leave contact details and vehicle
          identification numbers out of search text.
        </Section>

        <Section colors={colors} title="Web discovery">
          When you choose Search the web with Brave, OmniShop sends your search
          text to our server and, if enabled, the Brave Search API. Our server
          may check a matching product page on Baltic Networks. Browser
          searches send the query directly to the search engine you open.
          Leave out contact details and vehicle identification numbers.
        </Section>

        <Section colors={colors} title="Price data">
          Prices are fetched from public distributor and seller websites. We do
          not send your watchlist or account details to those sites; they
          receive only the product model or product page being looked up.
        </Section>

        <Section colors={colors} title="Marketplace sessions and imports">
          When you open a distributor or marketplace in the in-app browser,
          that site may set cookies on your device. We do not receive those
          cookies, and clearing site sessions removes them. Import and export
          files you choose (backup or CSV) are read or written on your device;
          the resulting watchlist may sync like any other change, but the file
          itself is not uploaded.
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
          delete it. Other signed-in devices keep their local copy until they
          sign out or clear app data. Encrypted disaster-recovery backups may
          retain a copy for up to seven daily snapshots; those copies roll off
          on the same schedule.
        </Section>

        <Section colors={colors} title="Contact">
          {`Questions about this policy: ${getSupportEmail()}`}
        </Section>
      </ScrollView>
    </ScreenContainer>
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "@/components/route-error-boundary";
