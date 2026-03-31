import { View, Text, TouchableOpacity } from "react-native";
import { useMemo } from "react";
import { createStyles } from "../assets/styles/home.styles";
import { useTheme } from "../context/ThemeContext";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { formatCurrencyInr } from "../lib/localeFormat";

export const BalanceCard = ({ summary, onSetBudget }) => {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const monthlyBudget = summary.monthly_budget || 0;
  const monthlySpending = summary.monthly_spending || 0;
  const remainingBudget = monthlyBudget - monthlySpending;
  const isOverBudget = summary.is_over_budget || false;
  const language = i18n.language;

  return (
    <View style={styles.balanceCard}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <Text style={styles.balanceTitle}>{t("totalBalance")}</Text>
        <TouchableOpacity
          onPress={onSetBudget}
          style={{
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: 12,
            backgroundColor: colors.background,
          }}
        >
          <Ionicons name="wallet-outline" size={16} color={colors.primary} />
          <Text style={{ marginLeft: 6, fontSize: 12, color: colors.primary, fontWeight: "600" }}>
            {t("budget") || "Budget"}
          </Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.balanceAmount}>{formatCurrencyInr(summary.balance, language)}</Text>
      <View style={styles.balanceStats}>
        <View style={styles.balanceStatItem}>
          <Text style={styles.balanceStatLabel}>{t("income")}</Text>
          <Text style={[styles.balanceStatAmount, { color: colors.income }]}>
            +{formatCurrencyInr(summary.income, language)}
          </Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.balanceStatItem}>
          <Text style={styles.balanceStatLabel}>{t("expense")}</Text>
          <Text style={[styles.balanceStatAmount, { color: colors.expense }]}>
            -{formatCurrencyInr(Math.abs(parseFloat(summary.expenses)), language)}
          </Text>
        </View>
      </View>
      {monthlyBudget > 0 && (
        <View
          style={{
            marginTop: 16,
            paddingTop: 16,
            borderTopWidth: 1,
            borderTopColor: colors.border,
          }}
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 8 }}>
            <Text style={{ fontSize: 14, color: colors.textLight }}>
              {t("monthlyBudget") || "Monthly Budget"}
            </Text>
            <Text style={{ fontSize: 14, fontWeight: "600", color: colors.text }}>
              {formatCurrencyInr(monthlyBudget, language)}
            </Text>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 8 }}>
            <Text style={{ fontSize: 14, color: colors.textLight }}>
              {t("spent") || "Spent"}
            </Text>
            <Text
              style={{
                fontSize: 14,
                fontWeight: "600",
                color: isOverBudget ? colors.expense : colors.text,
              }}
            >
              {formatCurrencyInr(monthlySpending, language)}
            </Text>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ fontSize: 14, color: colors.textLight }}>
              {t("remaining") || "Remaining"}
            </Text>
            <Text
              style={{
                fontSize: 14,
                fontWeight: "600",
                color: isOverBudget ? colors.expense : remainingBudget >= 0 ? colors.income : colors.expense,
              }}
            >
              {formatCurrencyInr(remainingBudget, language)}
            </Text>
          </View>
          {isOverBudget && (
            <View
              style={{
                marginTop: 12,
                padding: 10,
                backgroundColor: "#FEE2E2",
                borderRadius: 8,
                flexDirection: "row",
                alignItems: "flex-start",
              }}
            >
              <Ionicons
                name="warning"
                size={18}
                color={colors.expense}
                style={{ marginTop: 1 }}
              />
              <Text
                style={{
                  marginLeft: 8,
                  fontSize: 12,
                  color: colors.expense,
                  fontWeight: "600",
                  flex: 1,
                  flexShrink: 1,
                  lineHeight: 17,
                }}
              >
                {t("overBudget") || "You've exceeded your monthly budget!"}
              </Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
};
