import {
  View,
  Text,
  Alert,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import { useUser } from "@clerk/clerk-expo";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { API_URL } from "../../constants/api";
import { createStyles } from "../../assets/styles/create.styles";
import { Ionicons } from "@expo/vector-icons";
import { CustomAlert } from "../../components/CustomAlert";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view";
import { useTheme } from "../../context/ThemeContext";

const SPLIT_SUFFIX_REGEX = /\s*\[Split x(\d+) \| Rs ([\d.]+) each\]\s*$/i;

const stripSplitSuffix = (value) => (value || "").replace(SPLIT_SUFFIX_REGEX, "").trim();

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

const CreateScreen = () => {
  const router = useRouter();
  const { user } = useUser();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [isExpense, setIsExpense] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedFestival, setSelectedFestival] = useState("None");
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [splitCount, setSplitCount] = useState("2");
  const [successVisible, setSuccessVisible] = useState(false);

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
    if (!isExpense) {
      setSplitEnabled(false);
    }
  }, [isExpense]);

  const handleCreate = async () => {
    // validations
    if (!title.trim()) return Alert.alert("Error", "Please enter a transaction title");
    if (!amount || isNaN(parseFloat(amount)) || parseFloat(amount) <= 0) {
      Alert.alert("Error", "Please enter a valid amount");
      return;
    }

    if (!selectedCategory) return Alert.alert("Error", "Please select a category");

    if (splitEnabled && isExpense && splitCountNumber < 2) {
      return Alert.alert("Error", "Split count must be at least 2 people");
    }

    setIsLoading(true);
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

      const response = await fetch(`${API_URL}/transactions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          user_id: user.id,
          title: `${baseTitle}${splitMeta}`,
          amount: formattedAmount,
          category: selectedCategory,
          festival: selectedFestival === "None" ? null : selectedFestival,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.log(errorData);
        throw new Error(errorData.error || "Failed to create transaction");
      }

      setSuccessVisible(true);
    } catch (error) {
      Alert.alert("Error", error.message || "Failed to create transaction");
      console.error("Error creating transaction:", error);
    } finally {
      setIsLoading(false);  
    }
  };

  return (
    <View style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t("newTransaction")}</Text>
        <TouchableOpacity
          style={[styles.saveButtonContainer, isLoading && styles.saveButtonDisabled]}
          onPress={handleCreate}
          disabled={isLoading}
        >
          <Text style={styles.saveButton}>{isLoading ? "..." : t("save")}</Text>
          {!isLoading && <Ionicons name="checkmark" size={18} color={colors.primary} />}
        </TouchableOpacity>
      </View>

      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 24 }}
        enableOnAndroid
        extraScrollHeight={80}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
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
        </View>
      </KeyboardAwareScrollView>

      {isLoading && (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      )}

      <CustomAlert
        visible={successVisible}
        type="success"
        title={t("transactionCreatedTitle")}
        message={t("transactionCreatedMessage")}
        primaryLabel={t("noTransactionsCta")}
        onPrimary={() => {
          setSuccessVisible(false);
          router.back();
        }}
        dismissOnBackdrop={false}
      />
    </View>
  );
};
export default CreateScreen;
