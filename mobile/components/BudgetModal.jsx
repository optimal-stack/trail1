import { useState, useEffect } from "react";
import { View, Text, TouchableOpacity, Modal, TextInput, Alert } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { useBudget } from "../hooks/useBudget";
import { useTranslation } from "react-i18next";
import { formatCurrencyInr } from "../lib/localeFormat";

export default function BudgetModal({ userId, visible, onClose, onBudgetSet }) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const { budget, setMonthlyBudget, fetchBudget, isLoading } = useBudget(userId);
  const [amount, setAmount] = useState("");
  const monthlyBudget = Number(budget?.monthly_budget ?? 0) || 0;

  useEffect(() => {
    if (visible) {
      fetchBudget();
    }
  }, [visible, fetchBudget]);

  useEffect(() => {
    if (visible && monthlyBudget > 0) {
      setAmount(monthlyBudget.toString());
    } else {
      setAmount("");
    }
  }, [visible, monthlyBudget]);

  const handleSave = async () => {
    const budgetAmount = parseFloat(amount);
    if (isNaN(budgetAmount) || budgetAmount < 0) {
      Alert.alert("Error", "Please enter a valid budget amount");
      return;
    }

    const result = await setMonthlyBudget(budgetAmount);
    if (result.success) {
      onBudgetSet?.();
      onClose();
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: "rgba(0,0,0,0.5)",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <View
          style={{
            backgroundColor: colors.card,
            borderRadius: 16,
            padding: 24,
            width: "85%",
            maxWidth: 400,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 20 }}>
            <Ionicons name="wallet-outline" size={24} color={colors.primary} />
            <Text
              style={{
                fontSize: 20,
                fontWeight: "600",
                color: colors.text,
                marginLeft: 12,
              }}
            >
              {t("setMonthlyBudget") || "Set Monthly Budget"}
            </Text>
          </View>

          <Text
            style={{
              fontSize: 14,
              color: colors.textLight,
              marginBottom: 16,
            }}
          >
            {t("budgetDescription") ||
              "Set your monthly spending limit. You'll be alerted when you exceed it."}
          </Text>

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              backgroundColor: colors.background,
              borderRadius: 12,
              paddingHorizontal: 16,
              paddingVertical: 12,
              marginBottom: 20,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <Text style={{ fontSize: 18, color: colors.text, marginRight: 8 }}>Rs</Text>
            <TextInput
              style={{
                flex: 1,
                fontSize: 18,
                color: colors.text,
                padding: 0,
              }}
              placeholder="0.00"
              placeholderTextColor={colors.textLight}
              value={amount}
              onChangeText={setAmount}
              keyboardType="numeric"
              autoFocus
            />
          </View>

          {monthlyBudget > 0 && (
            <Text
              style={{
                fontSize: 12,
                color: colors.textLight,
                marginBottom: 20,
                fontStyle: "italic",
              }}
            >
              {t("currentBudget") || "Current budget"}: {formatCurrencyInr(monthlyBudget, i18n.language)}
            </Text>
          )}

          <View style={{ flexDirection: "row", gap: 12 }}>
            <TouchableOpacity
              onPress={onClose}
              style={{
                flex: 1,
                paddingVertical: 12,
                borderRadius: 12,
                backgroundColor: colors.background,
                alignItems: "center",
              }}
            >
              <Text style={{ color: colors.text, fontWeight: "600" }}>
                {t("cancel") || "Cancel"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleSave}
              disabled={isLoading}
              style={{
                flex: 1,
                paddingVertical: 12,
                borderRadius: 12,
                backgroundColor: colors.primary,
                alignItems: "center",
                opacity: isLoading ? 0.6 : 1,
              }}
            >
              <Text style={{ color: colors.white, fontWeight: "600" }}>
                {isLoading ? (t("saving") || "Saving...") : t("save") || "Save"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}
