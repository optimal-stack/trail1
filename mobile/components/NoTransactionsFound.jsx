import { Ionicons } from "@expo/vector-icons";
import { Text, TouchableOpacity, View } from "react-native";
import { useMemo } from "react";
import { createStyles } from "../assets/styles/home.styles";
import { useTheme } from "../context/ThemeContext";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

const NoTransactionsFound = () => {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.emptyState}>
      <Ionicons
        name="receipt-outline"
        size={60}
        color={colors.textLight}
        style={styles.emptyStateIcon}
      />
      <Text style={styles.emptyStateTitle}>{t("noTransactionsTitle")}</Text>
      <Text style={styles.emptyStateText}>{t("noTransactionsDescription")}</Text>
      <TouchableOpacity style={styles.emptyStateButton} onPress={() => router.push("/create")}>
        <Ionicons name="add-circle" size={18} color={colors.white} />
        <Text style={styles.emptyStateButtonText}>{t("noTransactionsCta")}</Text>
      </TouchableOpacity>
    </View>
  );
};
export default NoTransactionsFound;
