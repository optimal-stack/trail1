import { Modal, View, Text, TouchableOpacity, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { formatCurrencyInr } from "../lib/localeFormat";

const formatAmount = (amount, language) => {
  const value = Number(amount) || 0;
  const sign = value >= 0 ? "+" : "-";
  return `${sign}${formatCurrencyInr(Math.abs(value), language)}`;
};

const renderRow = (row, colors, t, language) => {
  const amountColor = row.parsed.amount >= 0 ? colors.income : colors.expense;

  return (
    <View
      key={`${row.lineNumber}-${row.parsed.external_ref || "noref"}`}
      style={{
        borderWidth: 1,
        borderColor: row.isValid ? colors.border : colors.expense,
        borderRadius: 12,
        padding: 12,
        marginBottom: 10,
        backgroundColor: colors.card,
      }}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
        <Text style={{ color: colors.text, fontWeight: "700", flex: 1 }} numberOfLines={1}>
          {row.parsed.title}
        </Text>
        <Text style={{ color: amountColor, fontWeight: "700" }}>
          {formatAmount(row.parsed.amount, language)}
        </Text>
      </View>
      <Text style={{ color: colors.textLight, fontSize: 12 }}>
        {t("category", { defaultValue: "Category" })}: {row.parsed.category}
      </Text>
      {row.parsed.merchant ? (
        <Text style={{ color: colors.textLight, fontSize: 12 }}>
          {t("merchant", { defaultValue: "Merchant" })}: {row.parsed.merchant}
        </Text>
      ) : null}
      {!row.isValid ? (
        <Text style={{ color: colors.expense, marginTop: 6, fontSize: 12 }}>
          {row.errors.join(", ")}
        </Text>
      ) : null}
    </View>
  );
};

const ImportPreviewModal = ({
  visible,
  onClose,
  onConfirm,
  validRows,
  invalidRows,
  isImporting,
  colors,
}) => {
  const { t, i18n } = useTranslation();
  const totalRows = validRows.length + invalidRows.length;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: "rgba(0,0,0,0.35)",
          justifyContent: "center",
          padding: 16,
        }}
      >
        <View
          style={{
            maxHeight: "85%",
            borderRadius: 16,
            backgroundColor: colors.background,
            padding: 16,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 10,
            }}
          >
            <Text style={{ color: colors.text, fontSize: 18, fontWeight: "700" }}>
              {t("csvImportPreview", { defaultValue: "CSV Import Preview" })}
            </Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color={colors.text} />
            </TouchableOpacity>
          </View>

          <Text style={{ color: colors.textLight, marginBottom: 12 }}>
            {t("total", { defaultValue: "Total" })}: {totalRows} | {t("valid", { defaultValue: "Valid" })}: {validRows.length} | {t("invalid", { defaultValue: "Invalid" })}: {invalidRows.length}
          </Text>

          <ScrollView showsVerticalScrollIndicator={false}>
            {validRows.map((row) => renderRow(row, colors, t, i18n.language))}
            {invalidRows.length > 0 ? (
              <View style={{ marginTop: 8 }}>
                <Text style={{ color: colors.expense, fontWeight: "700", marginBottom: 8 }}>
                  {t("skippedRowsInvalid", { defaultValue: "Skipped rows (invalid)" })}
                </Text>
                {invalidRows.map((row) => renderRow(row, colors, t, i18n.language))}
              </View>
            ) : null}
          </ScrollView>

          <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
            <TouchableOpacity
              onPress={onClose}
              style={{
                flex: 1,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 10,
                paddingVertical: 12,
                alignItems: "center",
              }}
            >
              <Text style={{ color: colors.text, fontWeight: "600" }}>
                {t("cancel", { defaultValue: "Cancel" })}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              disabled={isImporting || validRows.length === 0}
              onPress={onConfirm}
              style={{
                flex: 1,
                borderRadius: 10,
                paddingVertical: 12,
                alignItems: "center",
                backgroundColor: isImporting || validRows.length === 0 ? colors.textLight : colors.primary,
              }}
            >
              <Text style={{ color: colors.white, fontWeight: "700" }}>
                {isImporting
                  ? t("importing", { defaultValue: "Importing..." })
                  : t("importRowsCta", {
                      count: validRows.length,
                      defaultValue: `Import ${validRows.length} Rows`,
                    })}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default ImportPreviewModal;
