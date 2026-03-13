import {
  View,
  Text,
  Alert,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useMemo, useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { API_URL } from "../../constants/api";
import { createStyles } from "../../assets/styles/create.styles";
import { Ionicons } from "@expo/vector-icons";
import { formatDate } from "../../lib/utils";
import { useTheme } from "../../context/ThemeContext";

const SPLIT_SUFFIX_REGEX = /\s*\[Split x(\d+) \| Rs ([\d.]+) each\]\s*$/i;

const stripSplitSuffix = (value) => (value || "").replace(SPLIT_SUFFIX_REGEX, "").trim();

const extractSplitMeta = (value) => {
  const match = (value || "").match(SPLIT_SUFFIX_REGEX);
  if (!match) {
    return { isSplit: false, count: null, each: null };
  }
  return {
    isSplit: true,
    count: parseInt(match[1], 10),
    each: match[2],
  };
};

const CATEGORIES = [
  { id: "food", name: "Food & Drinks", icon: "fast-food" },
  { id: "shopping", name: "Shopping", icon: "cart" },
  { id: "transportation", name: "Transportation", icon: "car" },
  { id: "entertainment", name: "Entertainment", icon: "film" },
  { id: "bills", name: "Bills", icon: "receipt" },
  { id: "income", name: "Income", icon: "cash" },
  { id: "other", name: "Other", icon: "ellipsis-horizontal" },
];

const FESTIVALS = [
  "None",
  "Diwali",
  "Durga Puja",
  "Eid",
  "Christmas",
  "Pongal",
  "Onam",
  "Navratri",
  "Holi",
];

const TransactionDetailScreen = () => {
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [transaction, setTransaction] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);

  // Form state
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [isExpense, setIsExpense] = useState(true);
  const [selectedFestival, setSelectedFestival] = useState("None");
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [splitCount, setSplitCount] = useState("2");

  const splitCountNumber = useMemo(() => {
    const parsed = parseInt(splitCount, 10);
    if (!Number.isFinite(parsed)) return 2;
    return Math.max(2, Math.min(parsed, 50));
  }, [splitCount]);

  const splitPerPerson = useMemo(() => {
    const numericAmount = parseFloat(amount);
    if (!splitEnabled || !isExpense || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      return null;
    }
    return (numericAmount / splitCountNumber).toFixed(2);
  }, [amount, splitEnabled, splitCountNumber, isExpense]);

  useEffect(() => {
    if (id) {
      fetchTransaction();
    }
  }, [id]);

  const fetchTransaction = async () => {
    try {
      setIsLoading(true);
      const response = await fetch(`${API_URL}/transactions/detail/${id}`);

      if (!response.ok) {
        throw new Error("Failed to fetch transaction");
      }

      const data = await response.json();
      setTransaction(data);
      const splitMeta = extractSplitMeta(data.title || "");

      // Populate form with transaction data
      setTitle(stripSplitSuffix(data.title || ""));
      setAmount(Math.abs(parseFloat(data.amount) || 0).toString());
      setSelectedCategory(data.category || "");
      setIsExpense(parseFloat(data.amount) < 0);
      setSelectedFestival(data.festival || "None");
      setSplitEnabled(Boolean(splitMeta.isSplit));
      setSplitCount(splitMeta.count ? String(splitMeta.count) : "2");
    } catch (error) {
      console.error("Error fetching transaction:", error);
      Alert.alert("Error", "Failed to load transaction details");
      router.back();
    } finally {
      setIsLoading(false);
    }
  };

  const handleUpdate = async () => {
    // Validations
    if (!title.trim()) {
      return Alert.alert("Error", "Please enter a transaction title");
    }
    if (!amount || isNaN(parseFloat(amount)) || parseFloat(amount) <= 0) {
      return Alert.alert("Error", "Please enter a valid amount");
    }
    if (!selectedCategory) {
      return Alert.alert("Error", "Please select a category");
    }

    if (splitEnabled && isExpense && splitCountNumber < 2) {
      return Alert.alert("Error", "Split count must be at least 2 people");
    }

    setIsSaving(true);
    try {
      // Format the amount (negative for expenses, positive for income)
      const formattedAmount = isExpense
        ? -Math.abs(parseFloat(amount))
        : Math.abs(parseFloat(amount));

      const baseTitle = stripSplitSuffix(title);
      const splitMeta =
        splitEnabled && isExpense && splitPerPerson
          ? ` [Split x${splitCountNumber} | Rs ${splitPerPerson} each]`
          : "";

      const response = await fetch(`${API_URL}/transactions/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: `${baseTitle}${splitMeta}`,
          amount: formattedAmount,
          category: selectedCategory,
          festival: selectedFestival === "None" ? null : selectedFestival,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to update transaction");
      }

      Alert.alert("Success", "Transaction updated successfully", [
        {
          text: "OK",
          onPress: () => {
            setIsEditMode(false);
            fetchTransaction(); // Refresh data
          },
        },
      ]);
    } catch (error) {
      Alert.alert("Error", error.message || "Failed to update transaction");
      console.error("Error updating transaction:", error);
    } finally {
      setIsSaving(false);
    }
  };

  useEffect(() => {
    if (!isExpense) {
      setSplitEnabled(false);
    }
  }, [isExpense]);

  if (isLoading) {
    return (
      <View style={[styles.container, { justifyContent: "center", alignItems: "center" }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={{ marginTop: 16, color: colors.textLight }}>Loading transaction...</Text>
      </View>
    );
  }

  if (!transaction) {
    return (
      <View style={[styles.container, { justifyContent: "center", alignItems: "center" }]}>
        <Text style={{ color: colors.textLight }}>Transaction not found</Text>
        <TouchableOpacity
          onPress={() => router.back()}
          style={{
            marginTop: 16,
            padding: 12,
            backgroundColor: colors.primary,
            borderRadius: 8,
          }}
        >
          <Text style={{ color: colors.white }}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const isIncome = parseFloat(transaction.amount) > 0;
  const viewSplitMeta = extractSplitMeta(transaction?.title || "");

  return (
    <View style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {isEditMode ? (t("editTransaction") || "Edit Transaction") : (t("transactionDetails") || "Transaction Details")}
        </Text>
        {!isEditMode ? (
          <TouchableOpacity
            style={styles.saveButtonContainer}
            onPress={() => setIsEditMode(true)}
          >
            <Ionicons name="create-outline" size={18} color={colors.primary} />
            <Text style={styles.saveButton}>{t("edit") || "Edit"}</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.saveButtonContainer, isSaving && styles.saveButtonDisabled]}
            onPress={handleUpdate}
            disabled={isSaving}
          >
            <Text style={styles.saveButton}>{isSaving ? "..." : t("save")}</Text>
            {!isSaving && <Ionicons name="checkmark" size={18} color={colors.primary} />}
          </TouchableOpacity>
        )}
      </View>

      <ScrollView style={styles.card} showsVerticalScrollIndicator={false}>
        {!isEditMode ? (
          // VIEW MODE - Display transaction details
          <>
            <View style={{ marginBottom: 24 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 20,
                }}
              >
                <View
                  style={{
                    width: 80,
                    height: 80,
                    borderRadius: 40,
                    backgroundColor: isIncome ? colors.income + "20" : colors.expense + "20",
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  <Ionicons
                    name={CATEGORIES.find((c) => c.name === transaction.category)?.icon || "pricetag-outline"}
                    size={40}
                    color={isIncome ? colors.income : colors.expense}
                  />
                </View>
              </View>

              <Text
                style={{
                  fontSize: 32,
                  fontWeight: "bold",
                  color: isIncome ? colors.income : colors.expense,
                  textAlign: "center",
                  marginBottom: 8,
                }}
              >
                {isIncome ? "+" : "-"}Rs {Math.abs(parseFloat(transaction.amount)).toFixed(2)}
              </Text>

              <Text
                style={{
                  fontSize: 18,
                  fontWeight: "600",
                  color: colors.text,
                  textAlign: "center",
                  marginBottom: 4,
                }}
              >
                {stripSplitSuffix(transaction.title)}
              </Text>

              <Text
                style={{
                  fontSize: 14,
                  color: colors.textLight,
                  textAlign: "center",
                }}
              >
                {transaction.category}
              </Text>
            </View>

            <View
              style={{
                backgroundColor: colors.background,
                borderRadius: 12,
                padding: 16,
                marginBottom: 16,
              }}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 12 }}>
                <Text style={{ fontSize: 14, color: colors.textLight }}>{t("status") || "Status"}</Text>
                <Text
                  style={{
                    fontSize: 14,
                    fontWeight: "600",
                    color: isIncome ? colors.income : colors.expense,
                  }}
                >
                  {isIncome ? (t("credited") || "Credited") : (t("debited") || "Debited")}
                </Text>
              </View>

              <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 12 }}>
                <Text style={{ fontSize: 14, color: colors.textLight }}>{t("date") || "Date"}</Text>
                <Text style={{ fontSize: 14, fontWeight: "600", color: colors.text }}>
                  {formatDate(transaction.created_at)}
                </Text>
              </View>

              {transaction.festival && (
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text style={{ fontSize: 14, color: colors.textLight }}>
                    {t("festival") || "Festival"}
                  </Text>
                  <Text style={{ fontSize: 14, fontWeight: "600", color: colors.text }}>
                    {transaction.festival}
                  </Text>
                </View>
              )}

              {viewSplitMeta.isSplit && (
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 12 }}>
                  <Text style={{ fontSize: 14, color: colors.textLight }}>Split</Text>
                  <Text style={{ fontSize: 14, fontWeight: "600", color: colors.text }}>
                    {viewSplitMeta.count} people • Rs {viewSplitMeta.each} each
                  </Text>
                </View>
              )}
            </View>
          </>
        ) : (
          // EDIT MODE - Form fields
          <>
            <View style={styles.typeSelector}>
              {/* EXPENSE SELECTOR */}
              <TouchableOpacity
                style={[styles.typeButton, isExpense && styles.typeButtonActive]}
                onPress={() => setIsExpense(true)}
              >
                <Ionicons
                  name="arrow-down-circle"
                  size={22}
                  color={isExpense ? colors.white : colors.expense}
                  style={styles.typeIcon}
                />
                <Text style={[styles.typeButtonText, isExpense && styles.typeButtonTextActive]}>
                  {t("expense")}
                </Text>
              </TouchableOpacity>

              {/* INCOME SELECTOR */}
              <TouchableOpacity
                style={[styles.typeButton, !isExpense && styles.typeButtonActive]}
                onPress={() => setIsExpense(false)}
              >
                <Ionicons
                  name="arrow-up-circle"
                  size={22}
                  color={!isExpense ? colors.white : colors.income}
                  style={styles.typeIcon}
                />
                <Text style={[styles.typeButtonText, !isExpense && styles.typeButtonTextActive]}>
                  {t("income")}
                </Text>
              </TouchableOpacity>
            </View>

            {/* AMOUNT CONTAINER */}
            <View style={styles.amountContainer}>
              <Text style={styles.currencySymbol}>Rs</Text>
              <TextInput
                style={styles.amountInput}
                placeholder={t("amountPlaceholder")}
                placeholderTextColor={colors.textLight}
                value={amount}
                onChangeText={setAmount}
                keyboardType="numeric"
              />
            </View>

            {isExpense && (
              <View style={styles.splitCard}>
                <View style={styles.splitHeader}>
                  <Text style={styles.splitTitle}>Split bill (like Splitwise)</Text>
                  <TouchableOpacity
                    style={[
                      styles.splitToggleButton,
                      splitEnabled && styles.splitToggleButtonActive,
                    ]}
                    onPress={() => setSplitEnabled((prev) => !prev)}
                  >
                    <Text
                      style={[
                        styles.splitToggleButtonText,
                        splitEnabled && styles.splitToggleButtonTextActive,
                      ]}
                    >
                      {splitEnabled ? "ON" : "OFF"}
                    </Text>
                  </TouchableOpacity>
                </View>

                {splitEnabled && (
                  <>
                    <View style={styles.splitControls}>
                      <Text style={styles.splitLabel}>No. of people</Text>
                      <TextInput
                        style={styles.splitCountInput}
                        keyboardType="number-pad"
                        value={splitCount}
                        onChangeText={(value) => setSplitCount(value.replace(/[^0-9]/g, ""))}
                        maxLength={2}
                      />
                      <Text style={styles.splitPreview}>
                        Rs {splitPerPerson || "0.00"} each
                      </Text>
                    </View>
                    <Text style={styles.splitHint}>
                      Saved in title as split metadata for easy tracking.
                    </Text>
                  </>
                )}
              </View>
            )}

            {/* INPUT CONTAINER */}
            <View style={styles.inputContainer}>
              <Ionicons
                name="create-outline"
                size={22}
                color={colors.textLight}
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder={t("transactionTitle")}
                placeholderTextColor={colors.textLight}
                value={title}
                onChangeText={setTitle}
              />
            </View>

            {/* TITLE */}
            <Text style={styles.sectionTitle}>
              <Ionicons name="pricetag-outline" size={16} color={colors.text} /> {t("category")}
            </Text>

            <View style={styles.categoryGrid}>
              {CATEGORIES.map((category) => (
                <TouchableOpacity
                  key={category.id}
                  style={[
                    styles.categoryButton,
                    selectedCategory === category.name && styles.categoryButtonActive,
                  ]}
                  onPress={() => setSelectedCategory(category.name)}
                >
                  <Ionicons
                    name={category.icon}
                    size={20}
                    color={selectedCategory === category.name ? colors.white : colors.text}
                    style={styles.categoryIcon}
                  />
                  <Text
                    style={[
                      styles.categoryButtonText,
                      selectedCategory === category.name && styles.categoryButtonTextActive,
                    ]}
                  >
                    {category.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* FESTIVAL TAG */}
            <Text style={styles.sectionTitle}>
              <Ionicons name="gift-outline" size={16} color={colors.text} /> {t("festivalOptional")}
            </Text>
            <View style={styles.categoryGrid}>
              {FESTIVALS.map((fest) => (
                <TouchableOpacity
                  key={fest}
                  style={[
                    styles.categoryButton,
                    selectedFestival === fest && styles.categoryButtonActive,
                  ]}
                  onPress={() => setSelectedFestival(fest)}
                >
                  <Text
                    style={[
                      styles.categoryButtonText,
                      selectedFestival === fest && styles.categoryButtonTextActive,
                    ]}
                  >
                    {fest}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              onPress={() => setIsEditMode(false)}
              style={{
                marginTop: 16,
                padding: 12,
                backgroundColor: colors.background,
                borderRadius: 12,
                alignItems: "center",
              }}
            >
              <Text style={{ color: colors.text, fontWeight: "600" }}>
                {t("cancel") || "Cancel"}
              </Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>

      {isSaving && (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      )}
    </View>
  );
};

export default TransactionDetailScreen;


