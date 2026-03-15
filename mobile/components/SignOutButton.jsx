import { useClerk } from "@clerk/clerk-expo";
import { TouchableOpacity } from "react-native";
import { useMemo, useState } from "react";
import { createStyles } from "../assets/styles/home.styles";
import { useTheme } from "../context/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { CustomAlert } from "./CustomAlert";
import { useTranslation } from "react-i18next";

export const SignOutButton = () => {
  const { t } = useTranslation();
  const { signOut } = useClerk();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [logoutConfirmVisible, setLogoutConfirmVisible] = useState(false);

  const handleSignOut = async () => {
    setLogoutConfirmVisible(true);
  };

  return (
    <>
      <TouchableOpacity style={styles.logoutButton} onPress={handleSignOut}>
        <Ionicons name="log-out-outline" size={22} color={colors.text} />
      </TouchableOpacity>

      <CustomAlert
        visible={logoutConfirmVisible}
        type="warning"
        title={t("logoutTitle", { defaultValue: "Logout" })}
        message={t("logoutConfirmMessage", {
          defaultValue: "Are you sure you want to logout?",
        })}
        primaryLabel={t("logoutAction", { defaultValue: "Logout" })}
        secondaryLabel={t("cancel")}
        onPrimary={async () => {
          setLogoutConfirmVisible(false);
          await signOut();
        }}
        onSecondary={() => setLogoutConfirmVisible(false)}
      />
    </>
  );
};
