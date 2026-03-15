import { useUser } from "@clerk/clerk-expo";
import { useRouter } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { FlatList, RefreshControl, Text, TouchableOpacity, View } from "react-native";
import { SignOutButton } from "@/components/SignOutButton";
import { useTransactions } from "../../hooks/useTransactions";
import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { useTranslation } from "react-i18next";
import LanguagePicker from "../../components/LanguagePicker";
import PageLoader from "../../components/PageLoader";
import { createStyles } from "../../assets/styles/home.styles";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { BalanceCard } from "../../components/BalanceCard";
import { TransactionItem } from "../../components/TransactionItem";
import NoTransactionsFound from "../../components/NoTransactionsFound";
import BudgetModal from "../../components/BudgetModal";
import { CustomAlert } from "../../components/CustomAlert";
import ThemePicker from "../../components/ThemePicker";
import { formatCurrencyInr } from "../../lib/localeFormat";

export default function Page() {
  const { user } = useUser();
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [refreshing, setRefreshing] = useState(false);
  const [budgetModalVisible, setBudgetModalVisible] = useState(false);
  const [themePickerVisible, setThemePickerVisible] = useState(false);
  const [confirmDeleteVisible, setConfirmDeleteVisible] = useState(false);
  const [confirmDeleteAllVisible, setConfirmDeleteAllVisible] = useState(false);
  const [overBudgetAlertVisible, setOverBudgetAlertVisible] = useState(false);
  const [overBudgetAmount, setOverBudgetAmount] = useState(
    formatCurrencyInr(0, "en"),
  );
  const [pendingDeleteId, setPendingDeleteId] = useState(null);
  const { t, i18n } = useTranslation();
  const previousOverBudgetRef = useRef(false);
  const overBudgetInitializedRef = useRef(false);

  const primaryEmail = useMemo(() => {
    return (
      user?.primaryEmailAddress?.emailAddress ||
      user?.emailAddresses?.[0]?.emailAddress ||
      ""
    );
  }, [user]);

  const displayFirstName = useMemo(() => {
    const first = user?.firstName?.trim();
    if (first) return first;
    const full = user?.fullName?.trim();
    if (full) return full.split(" ")[0];
    const email = user?.emailAddresses?.[0]?.emailAddress;
    if (email) {
      const local = email.split("@")[0];
      const lettersOnly = local.replace(/[^A-Za-z]/g, "");
      const base = lettersOnly || "there";
      const capped = base.charAt(0).toUpperCase() + base.slice(1).toLowerCase();
      if (capped.length <= 14) return capped;
      return `${capped.slice(0, 11)}...`;
    }
    return "there";
  }, [user]);

  const {
    transactions,
    summary,
    isLoading,
    loadData,
    deleteTransaction,
    exportTransactionsPdf,
    deleteAllTransactions,
  } = useTransactions(user?.id, primaryEmail);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  useFocusEffect(
    useCallback(() => {
      if (!user?.id) return;
      loadData({ showLoader: false });
    }, [user?.id, loadData])
  );

  useEffect(() => {
    if (!user?.id) return;
    loadData();
  }, [user?.id, loadData]);

  // Check for overspending and show alert
  useEffect(() => {
    // Wait for initial summary fetch to complete before evaluating transitions.
    if (isLoading) {
      return;
    }

    // Avoid showing the alert on initial summary load/remount.
    if (!overBudgetInitializedRef.current) {
      previousOverBudgetRef.current = summary.is_over_budget || false;
      overBudgetInitializedRef.current = true;
      return;
    }

    if (summary.is_over_budget && !previousOverBudgetRef.current) {
      const overspendAmount = formatCurrencyInr(
        summary.monthly_spending - summary.monthly_budget,
        i18n.language,
      );
      setOverBudgetAmount(overspendAmount);
      setOverBudgetAlertVisible(true);
    }
    previousOverBudgetRef.current = summary.is_over_budget || false;
  }, [
    isLoading,
    summary.is_over_budget,
    summary.monthly_spending,
    summary.monthly_budget,
    i18n.language,
  ]);

  const handleDelete = (id) => {
    setPendingDeleteId(id);
    setConfirmDeleteVisible(true);
  };

  const handleDeleteAll = () => {
    if (!transactions || transactions.length === 0) {
      return;
    }

    setConfirmDeleteAllVisible(true);
  };

  if (isLoading && !refreshing) return <PageLoader />;

  return (
    <View style={styles.container}>
      {/* FlatList is a performant way to render long lists in React Native. */}
      {/* it renders items lazily — only those on the screen. */}
      <FlatList
        style={styles.transactionsList}
        contentContainerStyle={styles.transactionsListContent}
        data={transactions}
        ListHeaderComponent={
          <View style={styles.content}>
            {/* HEADER */}
            <View style={styles.header}>
              <View style={styles.headerTopRow}>
                {/* LEFT: logo + welcome */}
                <View style={styles.headerLeft}>
                  <View style={styles.welcomeContainer}>
                    <Text style={styles.welcomeText}>{t("welcome")},</Text>
                    <Text style={styles.usernameText} numberOfLines={1} ellipsizeMode="tail">
                      {displayFirstName}
                    </Text>
                  </View>
                </View>

                {/* RIGHT: quick actions */}
                <View style={styles.headerRight}>
                  <TouchableOpacity
                    style={styles.logoutButton}
                    onPress={() => setThemePickerVisible(true)}
                  >
                    <Ionicons name="color-palette-outline" size={20} color={colors.primary} />
                  </TouchableOpacity>
                  <LanguagePicker />
                  <SignOutButton />
                </View>
              </View>

              <TouchableOpacity style={styles.addButtonWide} onPress={() => router.push("/create")}>
                <Ionicons name="add" size={20} color="#FFF" />
                <Text style={styles.addButtonWideText}>{t("add")}</Text>
              </TouchableOpacity>
            </View>

            <BalanceCard
              summary={summary}
              onSetBudget={() => setBudgetModalVisible(true)}
            />

            <View style={styles.transactionsHeaderContainer}>
              <Text style={styles.sectionTitle}>{t("recentTransactions")}</Text>
              <View style={styles.transactionsActions}>
                <TouchableOpacity
                  onPress={() => router.push("/analytics")}
                >
                  <Ionicons name="analytics" size={22} color={colors.primary} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => router.push("/fixed-deposits")}
                >
                  <Ionicons name="hourglass-outline" size={22} color={colors.primary} />
                </TouchableOpacity>
                <TouchableOpacity onPress={exportTransactionsPdf}>
                  <Ionicons name="download-outline" size={22} color={colors.primary} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleDeleteAll}
                  disabled={!transactions || transactions.length === 0}
                >
                  <Ionicons
                    name="trash-outline"
                    size={22}
                    color={(!transactions || transactions.length === 0) ? colors.textLight : colors.expense}
                  />
                </TouchableOpacity>
              </View>
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.transactionRowWrapper}>
            <TransactionItem
              item={item}
              onDelete={handleDelete}
              onPress={(transaction) => router.push(`/transaction-detail?id=${transaction.id}`)}
            />
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.transactionRowWrapper}>
            <NoTransactionsFound />
          </View>
        }
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      />

      <BudgetModal
        userId={user?.id}
        visible={budgetModalVisible}
        onClose={() => setBudgetModalVisible(false)}
        onBudgetSet={() => {
          loadData();
        }}
      />

      <CustomAlert
        visible={confirmDeleteVisible}
        type="warning"
        title={t("deleteTransactionTitle")}
        message={t("deleteTransactionMessage")}
        primaryLabel={t("deleteTransactionPrimary")}
        secondaryLabel={t("cancel")}
        onPrimary={() => {
          if (pendingDeleteId != null) {
            deleteTransaction(pendingDeleteId);
          }
          setConfirmDeleteVisible(false);
          setPendingDeleteId(null);
        }}
        onSecondary={() => {
          setConfirmDeleteVisible(false);
          setPendingDeleteId(null);
        }}
      />

      <CustomAlert
        visible={confirmDeleteAllVisible}
        type="error"
        title={t("deleteAllTitle")}
        message={t("deleteAllMessage")}
        primaryLabel={t("deleteAllPrimary")}
        secondaryLabel={t("cancel")}
        onPrimary={() => {
          deleteAllTransactions();
          setConfirmDeleteAllVisible(false);
        }}
        onSecondary={() => {
          setConfirmDeleteAllVisible(false);
        }}
      />

      <CustomAlert
        visible={overBudgetAlertVisible}
        type="warning"
        title={t("budgetExceeded") || "Budget Exceeded!"}
        message={
          t("budgetExceededAmountMessage", {
            amount: overBudgetAmount,
            defaultValue:
              "You have exceeded your monthly budget by {{amount}}. Please review your spending.",
          })
        }
        primaryLabel={t("ok") || "OK"}
        onPrimary={() => setOverBudgetAlertVisible(false)}
        dismissOnBackdrop={false}
      />

      <ThemePicker
        visible={themePickerVisible}
        onClose={() => setThemePickerVisible(false)}
      />
    </View>
  );
}
