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
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { API_URL } from "../../constants/api";
import { createStyles } from "../../assets/styles/create.styles";
import { Ionicons } from "@expo/vector-icons";
import { CustomAlert } from "../../components/CustomAlert";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view";
import { useTheme } from "../../context/ThemeContext";
import { useTransactionImport } from "../../hooks/useTransactionImport";
import { useAiAssistant } from "../../hooks/useAiAssistant";
import {
  parseTransactionsFromCsv,
  parseTransactionsFromSpreadsheet,
} from "../../lib/csvImport";
import { parseSmartEntryText } from "../../lib/smartEntryParser";
import ImportPreviewModal from "../../components/ImportPreviewModal";
import { useWallet } from "../../context/WalletContext";

const CATEGORIES = [
  { id: "food", name: "Food & Drinks", icon: "fast-food" },
  { id: "shopping", name: "Shopping", icon: "cart" },
  { id: "transportation", name: "Transportation", icon: "car" },
  { id: "entertainment", name: "Entertainment", icon: "film" },
  { id: "bills", name: "Bills", icon: "receipt" },
  { id: "income", name: "Income", icon: "cash" },
  { id: "other", name: "Other", icon: "ellipsis-horizontal" },
];

const categoryLabelKey = {
  "Food & Drinks": "categoryFoodDrinks",
  Shopping: "categoryShopping",
  Transportation: "categoryTransportation",
  Entertainment: "categoryEntertainment",
  Bills: "categoryBills",
  Income: "categoryIncome",
  Other: "categoryOther",
};

const CreateScreen = () => {
  const router = useRouter();
  const { user } = useUser();
  const { t } = useTranslation();
  const { selectedWallet } = useWallet();
  const { colors } = useTheme();
  const { importTransactions, isImporting } = useTransactionImport();
  const {
    categorizeTransaction,
    categorizeTransactionsBatch,
    parseReceiptText,
    parseBankStatementPdf,
  } = useAiAssistant();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [isExpense, setIsExpense] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [successVisible, setSuccessVisible] = useState(false);
  const [importPreviewVisible, setImportPreviewVisible] = useState(false);
  const [importValidRows, setImportValidRows] = useState([]);
  const [importInvalidRows, setImportInvalidRows] = useState([]);
  const [importFileName, setImportFileName] = useState("");
  const [unsupportedFileAlertVisible, setUnsupportedFileAlertVisible] =
    useState(false);
  const [importCompletedVisible, setImportCompletedVisible] = useState(false);
  const [importCompletedMessage, setImportCompletedMessage] = useState("");
  const [inlineAlertVisible, setInlineAlertVisible] = useState(false);
  const [inlineAlertType, setInlineAlertType] = useState("warning");
  const [inlineAlertTitle, setInlineAlertTitle] = useState("");
  const [inlineAlertMessage, setInlineAlertMessage] = useState("");
  const [smartEntryText, setSmartEntryText] = useState("");
  const [isSmartParsing, setIsSmartParsing] = useState(false);

  const showInlineAlert = (type, titleText, messageText) => {
    setInlineAlertType(type);
    setInlineAlertTitle(titleText);
    setInlineAlertMessage(messageText);
    setInlineAlertVisible(true);
  };

  const getCategoryLabel = (name) =>
    t(categoryLabelKey[name] || "categoryOther", { defaultValue: name || "Other" });

  const applyAiBatchCategories = async (validRows) => {
    const payload = validRows.map((row) => ({
      title: row.parsed.title,
      merchant: row.parsed.merchant,
      notes: row.parsed.notes,
      amount: row.parsed.amount,
      currentCategory: row.parsed.category,
    }));

    const aiBatch = await categorizeTransactionsBatch(payload);
    if (!aiBatch?.suggestions?.length) {
      return validRows;
    }

    const suggestionMap = new Map(
      aiBatch.suggestions.map((item) => [item.index, item]),
    );

    return validRows.map((row, index) => {
      const suggestion = suggestionMap.get(index);
      if (!suggestion) return row;

      const existingCategory = String(row.parsed.category || "").trim();
      const shouldApply =
        suggestion.confidence >= 0.7 ||
        !existingCategory ||
        existingCategory.toLowerCase() === "other";

      if (!shouldApply) return row;

      return {
        ...row,
        parsed: {
          ...row.parsed,
          category: suggestion.category || row.parsed.category,
          merchant:
            suggestion.normalized_merchant || row.parsed.merchant || null,
        },
      };
    });
  };

  const handleImportCsv = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        // Some Android file providers hide CSV/XLSX for strict MIME filters.
        // Use a broad filter and validate extensions ourselves.
        type: "*/*",
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (result.canceled || !result.assets?.length) {
        return;
      }

      const file = result.assets[0];
      const fileName = String(file.name || "").trim();
      const extension = fileName.split(".").pop()?.toLowerCase() || "";

      if (!["csv", "xls", "xlsx", "pdf"].includes(extension)) {
        setUnsupportedFileAlertVisible(true);
        return;
      }

      let parsed = null;

      if (extension === "csv") {
        parsed = parseTransactionsFromCsv(
          await FileSystem.readAsStringAsync(file.uri, {
            encoding: "utf8",
          }),
        );
      } else if (extension === "xls" || extension === "xlsx") {
        parsed = parseTransactionsFromSpreadsheet(
          await FileSystem.readAsStringAsync(file.uri, {
            encoding: "base64",
          }),
        );
      } else if (extension === "pdf") {
        const base64Pdf = await FileSystem.readAsStringAsync(file.uri, {
          encoding: "base64",
        });

        const pdfParsed = await parseBankStatementPdf(base64Pdf, fileName);
        if (!pdfParsed) {
          showInlineAlert(
            "warning",
            t("importError", { defaultValue: "Import error" }),
            t("pdfParseFailed", {
              defaultValue:
                "Could not parse this PDF statement. Try a text-based bank statement PDF.",
            }),
          );
          return;
        }

        parsed = pdfParsed;
      }

      if (!parsed) {
        showInlineAlert(
          "warning",
          t("importError", { defaultValue: "Import error" }),
          t("failedReadCsv", { defaultValue: "Failed to read file" }),
        );
        return;
      }

      if (parsed.message) {
        Alert.alert(t("invalidCsv", { defaultValue: "Invalid CSV" }), parsed.message);
        return;
      }

      if (!parsed.validRows.length) {
        const invalidCount = Array.isArray(parsed.invalidRows)
          ? parsed.invalidRows.length
          : 0;

        showInlineAlert(
          "warning",
          t("noValidRows", { defaultValue: "No valid rows to import" }),
          t("noValidRowsMessage", {
            defaultValue:
              "We parsed the file, but none of the rows were valid. Check amount/date/title columns and try again.",
          }) + (invalidCount > 0 ? ` (${invalidCount} invalid rows)` : ""),
        );
        return;
      }

      const aiEnhancedRows = await applyAiBatchCategories(parsed.validRows);

      setImportFileName(fileName || "import.csv");
      setImportValidRows(aiEnhancedRows);
      setImportInvalidRows(parsed.invalidRows);
      setImportPreviewVisible(true);
    } catch (error) {
      Alert.alert(
        t("importError", { defaultValue: "Import error" }),
        error.message || t("failedReadCsv", { defaultValue: "Failed to read CSV file" }),
      );
    }
  };

  const handleSmartAutofill = async () => {
    const text = String(smartEntryText || "").trim();
    if (!text) {
      showInlineAlert(
        "warning",
        t("smartQuickEntry", { defaultValue: "Smart quick entry" }),
        t("quickEntryPasteFirst", {
          defaultValue: "Paste bank SMS, notification, or receipt OCR text first.",
        }),
      );
      return;
    }

    setIsSmartParsing(true);
    try {
      const smartParsed = parseSmartEntryText(text);

      if (smartParsed?.amount) {
        setAmount(String(smartParsed.amount));
        setIsExpense(Boolean(smartParsed.isExpense));
        setTitle(smartParsed.title || title);
        setSelectedCategory(smartParsed.category || selectedCategory || "Other");

        const shouldTryAiCategory =
          !smartParsed.category ||
          smartParsed.category.toLowerCase() === "other" ||
          !selectedCategory;

        if (shouldTryAiCategory && smartParsed.title) {
          const signedAmount = smartParsed.isExpense
            ? -Math.abs(Number(smartParsed.amount))
            : Math.abs(Number(smartParsed.amount));

          const suggestion = await categorizeTransaction({
            title: smartParsed.title,
            amount: signedAmount,
            currentCategory: smartParsed.category || selectedCategory || null,
          });

          if (suggestion?.category) {
            if (Number(suggestion.confidence) >= 0.65) {
              setSelectedCategory(suggestion.category);
            }
          }
        }

        showInlineAlert(
          "success",
          t("smartQuickEntry", { defaultValue: "Smart quick entry" }),
          t("quickEntryAutofilled", {
            defaultValue: "Fields auto-filled. Review and tap Save.",
          }),
        );
        return;
      }

      const receiptParsed = await parseReceiptText(text);
      if (!receiptParsed) {
        showInlineAlert(
          "warning",
          t("smartQuickEntry", { defaultValue: "Smart quick entry" }),
          t("receiptParserUnavailable", {
            defaultValue:
              "No valid details were found in this text. Paste clearer merchant and amount lines.",
          }),
        );
        return;
      }

      if (receiptParsed.merchant) {
        setTitle(receiptParsed.merchant);
      }

      if (
        Number.isFinite(Number(receiptParsed.amount)) &&
        Number(receiptParsed.amount) > 0
      ) {
        setIsExpense(true);
        setAmount(String(receiptParsed.amount));
      }

      if (receiptParsed.suggested_category) {
        setSelectedCategory(receiptParsed.suggested_category);
      }

      showInlineAlert(
        "success",
        t("smartQuickEntry", { defaultValue: "Smart quick entry" }),
        t("quickEntryAutofilled", {
          defaultValue: "Fields auto-filled. Review and tap Save.",
        }),
      );
    } finally {
      setIsSmartParsing(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!user?.id || importValidRows.length === 0) return;

    try {
      const payload = importValidRows.map((row) => row.parsed);
      const safeFileName = (importFileName || "import")
        .replace(/[^a-zA-Z0-9._-]/g, "-")
        .toLowerCase();
      const idempotencyKey = `${user.id}-${Date.now()}-${safeFileName}`;

      const response = await importTransactions({
        userId: user.id,
        walletId: selectedWallet?.id || null,
        source: "csv",
        idempotencyKey,
        transactions: payload,
      });

      setImportPreviewVisible(false);
      setImportValidRows([]);
      setImportInvalidRows([]);
      setImportFileName("");
      setImportCompletedMessage(
        `${t("importInserted", { defaultValue: "Inserted" })}: ${response.inserted_count}\n${t("importDuplicatesSkipped", { defaultValue: "Duplicates skipped" })}: ${response.duplicate_count}\n${t("importInvalidSkipped", { defaultValue: "Invalid skipped" })}: ${response.invalid_count}`,
      );
      setImportCompletedVisible(true);
    } catch (error) {
      // Hook already surfaces user-friendly alert.
      console.error("Error importing CSV:", error);
    }
  };

  const handleCreate = async () => {
    // validations
    if (!title.trim()) {
      showInlineAlert(
        "error",
        t("error", { defaultValue: "Error" }),
        t("enterTransactionTitle", { defaultValue: "Please enter a transaction title" }),
      );
      return;
    }
    if (!amount || isNaN(parseFloat(amount)) || parseFloat(amount) <= 0) {
      showInlineAlert(
        "error",
        t("error", { defaultValue: "Error" }),
        t("enterValidAmount", { defaultValue: "Please enter a valid amount" }),
      );
      return;
    }

    if (!selectedCategory) {
      showInlineAlert(
        "error",
        t("error", { defaultValue: "Error" }),
        t("selectCategory", { defaultValue: "Please select a category" }),
      );
      return;
    }

    setIsLoading(true);
    try {
      // Format the amount (negative for expenses, positive for income)
      const formattedAmount = isExpense
        ? -Math.abs(parseFloat(amount))
        : Math.abs(parseFloat(amount));

      const response = await fetch(`${API_URL}/transactions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          user_id: user.id,
          wallet_id: selectedWallet?.id || null,
          title: title.trim(),
          amount: formattedAmount,
          category: selectedCategory,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.log(errorData);
        throw new Error(
          errorData.error ||
            t("failedCreateTransaction", { defaultValue: "Failed to create transaction" }),
        );
      }

      setSuccessVisible(true);
    } catch (error) {
      Alert.alert(
        t("error", { defaultValue: "Error" }),
        error.message || t("failedCreateTransaction", { defaultValue: "Failed to create transaction" }),
      );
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
          <TouchableOpacity
            style={[styles.importStubButton, isImporting && styles.saveButtonDisabled]}
            onPress={handleImportCsv}
            disabled={isImporting}
          >
            <Ionicons name="cloud-upload-outline" size={18} color={colors.primary} />
            <Text style={styles.importStubButtonText}>
              {isImporting
                ? t("importing", { defaultValue: "Importing..." })
                : t("importFromCsv", {
                    defaultValue: "Import from CSV / Excel / PDF",
                  })}
            </Text>
          </TouchableOpacity>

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
          <Text style={styles.currencySymbol}>{t("currencySymbol", { defaultValue: "Rs" })}</Text>
          <TextInput
            style={styles.amountInput}
            placeholder={t("amountPlaceholder")}
            placeholderTextColor={colors.textLight}
            value={amount}
            onChangeText={setAmount}
            keyboardType="numeric"
          />
        </View>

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

          <View style={styles.receiptCard}>
            <Text style={styles.receiptTitle}>
              {t("quickEntrySmartTitle", {
                defaultValue: "Smart quick entry (SMS / notification / receipt OCR)",
              })}
            </Text>
            <TextInput
              style={styles.receiptInput}
              placeholder={t("quickEntrySmartPlaceholder", {
                defaultValue:
                  "Paste bank SMS, payment notification, or receipt OCR text",
              })}
              placeholderTextColor={colors.textLight}
              multiline
              numberOfLines={4}
              value={smartEntryText}
              onChangeText={setSmartEntryText}
            />
            <TouchableOpacity
              style={[styles.receiptParseButton, isSmartParsing && styles.saveButtonDisabled]}
              onPress={handleSmartAutofill}
              disabled={isSmartParsing}
            >
              <Ionicons name="flash-outline" size={16} color={colors.primary} />
              <Text style={styles.receiptParseButtonText}>
                {isSmartParsing
                  ? t("autofilling", { defaultValue: "Auto-filling..." })
                  : t("autofillFromSmartEntry", {
                      defaultValue: "Auto-fill from smart entry",
                    })}
              </Text>
            </TouchableOpacity>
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
                  {getCategoryLabel(category.name)}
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

      <ImportPreviewModal
        visible={importPreviewVisible}
        onClose={() => setImportPreviewVisible(false)}
        onConfirm={handleConfirmImport}
        validRows={importValidRows}
        invalidRows={importInvalidRows}
        isImporting={isImporting}
        colors={colors}
      />

      <CustomAlert
        visible={importCompletedVisible}
        type="success"
        title={t("importCompletedTitle", { defaultValue: "Import completed" })}
        message={importCompletedMessage}
        primaryLabel={t("done", { defaultValue: "Done" })}
        onPrimary={() => {
          setImportCompletedVisible(false);
          router.replace("/");
        }}
      />

      <CustomAlert
        visible={unsupportedFileAlertVisible}
        type="warning"
        title={t("unsupportedFileTitle", { defaultValue: "Unsupported file" })}
        message={t("unsupportedFileMessage", {
          defaultValue: "Please select a CSV, XLS, XLSX, or PDF file.",
        })}
        primaryLabel={t("ok")}
        onPrimary={() => setUnsupportedFileAlertVisible(false)}
      />

      <CustomAlert
        visible={inlineAlertVisible}
        type={inlineAlertType}
        title={inlineAlertTitle}
        message={inlineAlertMessage}
        primaryLabel={t("ok", { defaultValue: "OK" })}
        onPrimary={() => setInlineAlertVisible(false)}
      />
    </View>
  );
};
export default CreateScreen;
