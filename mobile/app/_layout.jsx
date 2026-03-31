import { Slot } from "expo-router";
import SafeScreen from "@/components/SafeScreen";
import { ClerkProvider } from "@clerk/clerk-expo";
import { tokenCache } from "@clerk/clerk-expo/token-cache";
import { StatusBar } from "expo-status-bar";
import { ThemeProvider, useTheme } from "../context/ThemeContext";
import { WalletProvider } from "../context/WalletContext";
import "../i18n";

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;

if (!publishableKey) {
  console.warn(
    "Missing EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY. " +
      "Create a Clerk application and set this env var in the 'mobile' project so login & signup work."
  );
}

function AppStatusBar() {
  const { currentTheme } = useTheme();
  return <StatusBar style={currentTheme === "dark" ? "light" : "dark"} />;
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
        <WalletProvider>
          <SafeScreen>
            <Slot />
          </SafeScreen>
          <AppStatusBar />
        </WalletProvider>
      </ClerkProvider>
    </ThemeProvider>
  );
}
