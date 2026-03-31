import { View, Text, TouchableOpacity } from "react-native";
import { useMemo } from "react";
import { Ionicons } from "@expo/vector-icons";
import { createStyles } from "../assets/styles/home.styles";
import { useTheme } from "../context/ThemeContext";
import { formatDate } from "../lib/utils";
import { Swipeable } from "react-native-gesture-handler";
import { useTranslation } from "react-i18next";
import { formatCurrencyInr } from "../lib/localeFormat";
import { formatTransferTitle } from "../lib/transferTitle";

const CATEGORY_ICONS = {
  "Food & Drinks": "fast-food",
  Shopping: "cart",
  Transportation: "car",
  Entertainment: "film",
  Bills: "receipt",
  Income: "cash",
  Other: "ellipsis-horizontal",
};

export const TransactionItem = ({
  item,
  onDelete,
  onPress,
  memberInitialsByUserId,
}) => {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const isIncome = parseFloat(item.amount) > 0;
  const statusText = isIncome
    ? t("credited", { defaultValue: "Credited" })
    : t("debited", { defaultValue: "Debited" });
  const iconName = CATEGORY_ICONS[item.category] || "pricetag-outline";
  const displayTitle = formatTransferTitle(item.title, memberInitialsByUserId);

  return (
    <View key={item.id} style={styles.transactionCard}>
      <Swipeable
        renderRightActions={() => (
          <TouchableOpacity
            style={styles.transactionSwipeDelete}
            onPress={() => onDelete(item.id)}
            activeOpacity={0.85}
          >
            <Ionicons name="trash-outline" size={22} color={colors.white} />
          </TouchableOpacity>
        )}
        friction={1.8}
        rightThreshold={48}
        overshootRight={false}
        onSwipeableOpen={() => onDelete(item.id)}
      >
        <TouchableOpacity
          style={styles.transactionContent}
          onPress={() => onPress?.(item)}
          activeOpacity={0.8}
        >
          <View style={styles.transactionMain}>
            <View style={styles.categoryIconContainer}>
              <Ionicons
                name={iconName}
                size={22}
                color={isIncome ? colors.income : colors.expense}
              />
            </View>

            <View style={styles.transactionLeft}>
              <Text style={styles.transactionTitle} numberOfLines={1} ellipsizeMode="tail">
                {displayTitle}
              </Text>
              <View style={styles.transactionMetaRow}>
                <Text
                  style={styles.transactionCategory}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {item.category}
                </Text>
                <View
                  style={[
                    styles.transactionStatusPill,
                    {
                      backgroundColor: isIncome
                        ? "rgba(16,185,129,0.12)"
                        : "rgba(239,68,68,0.12)",
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.transactionStatusPillText,
                      { color: isIncome ? colors.income : colors.expense },
                    ]}
                  >
                    {statusText}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          <View style={styles.transactionRight}>
            <Text
              style={[
                styles.transactionAmount,
                { color: isIncome ? colors.income : colors.expense },
              ]}
              numberOfLines={1}
            >
              {isIncome ? "+" : "-"}
              {formatCurrencyInr(Math.abs(parseFloat(item.amount)), i18n.language)}
            </Text>
            <Text style={styles.transactionDate} numberOfLines={1}>
              {formatDate(item.created_at)}
            </Text>
          </View>
        </TouchableOpacity>
      </Swipeable>
    </View>
  );
};
