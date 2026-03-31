import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { Text, TextInput, TouchableOpacity, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../context/ThemeContext";
import { createStyles } from "../../assets/styles/emi.styles";
import { formatCurrencyInr } from "../../lib/localeFormat";
import { CustomAlert } from "../../components/CustomAlert";

function calculateEmi(principal, annualRate, months) {
  const p = Number(principal);
  const rate = Number(annualRate);
  const n = Number(months);

  if (!Number.isFinite(p) || p <= 0) return null;
  if (!Number.isFinite(rate) || rate < 0) return null;
  if (!Number.isFinite(n) || n <= 0) return null;

  const monthlyRate = rate / 12 / 100;
  let emi = 0;

  if (monthlyRate === 0) {
    emi = p / n;
  } else {
    const power = Math.pow(1 + monthlyRate, n);
    emi = (p * monthlyRate * power) / (power - 1);
  }

  const totalPayment = emi * n;
  const totalInterest = totalPayment - p;

  return {
    emi,
    totalInterest,
    totalPayment,
    principal: p,
    months: n,
    annualRate: rate,
  };
}

export default function EmiCalculatorScreen() {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [loanAmount, setLoanAmount] = useState("");
  const [annualRate, setAnnualRate] = useState("");
  const [tenureMonths, setTenureMonths] = useState("");
  const [result, setResult] = useState(null);
  const [alertVisible, setAlertVisible] = useState(false);
  const [alertMessage, setAlertMessage] = useState("");

  const formatMoney = (value) => formatCurrencyInr(Number(value) || 0, i18n.language);

  const onCalculate = () => {
    const computed = calculateEmi(loanAmount, annualRate, tenureMonths);
    if (!computed) {
      setAlertMessage(
        t("emiValidation", {
          defaultValue: "Enter valid loan amount, interest rate, and tenure in months.",
        }),
      );
      setAlertVisible(true);
      return;
    }

    setResult(computed);
  };

  const onReset = () => {
    setLoanAmount("");
    setAnnualRate("");
    setTenureMonths("");
    setResult(null);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>

        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>{t("emiCalculator", { defaultValue: "EMI Calculator" })}</Text>
          <Text style={styles.headerSubtitle}>
            {t("emiSubtitle", {
              defaultValue: "Plan monthly loan installments instantly",
            })}
          </Text>
        </View>

        <View style={{ width: 24 }} />
      </View>

      <KeyboardAwareScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t("emiInputs", { defaultValue: "Loan Inputs" })}</Text>

          <TextInput
            style={styles.input}
            keyboardType="numeric"
            placeholder={t("loanAmount", { defaultValue: "Loan amount" })}
            placeholderTextColor={colors.textLight}
            value={loanAmount}
            onChangeText={setLoanAmount}
          />

          <View style={styles.row}>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              placeholder={t("annualInterestPercent", { defaultValue: "Annual interest %" })}
              placeholderTextColor={colors.textLight}
              value={annualRate}
              onChangeText={setAnnualRate}
            />

            <TextInput
              style={styles.input}
              keyboardType="numeric"
              placeholder={t("tenureMonths", { defaultValue: "Tenure (months)" })}
              placeholderTextColor={colors.textLight}
              value={tenureMonths}
              onChangeText={setTenureMonths}
            />
          </View>

          <TouchableOpacity style={styles.buttonPrimary} onPress={onCalculate}>
            <Ionicons name="calculator-outline" size={16} color={colors.white} />
            <Text style={styles.buttonPrimaryText}>{t("calculateEmi", { defaultValue: "Calculate EMI" })}</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.buttonSecondary} onPress={onReset}>
            <Ionicons name="refresh-outline" size={16} color={colors.text} />
            <Text style={styles.buttonSecondaryText}>{t("reset", { defaultValue: "Reset" })}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t("emiResults", { defaultValue: "Results" })}</Text>

          <View style={styles.resultGrid}>
            <View style={styles.resultTile}>
              <Text style={styles.resultLabel}>{t("monthlyEmi", { defaultValue: "Monthly EMI" })}</Text>
              <Text style={[styles.resultValue, { color: colors.primary }]}>
                {result ? formatMoney(result.emi) : "--"}
              </Text>
            </View>

            <View style={styles.resultTile}>
              <Text style={styles.resultLabel}>{t("totalInterest", { defaultValue: "Total interest" })}</Text>
              <Text style={[styles.resultValue, { color: colors.expense }]}>
                {result ? formatMoney(result.totalInterest) : "--"}
              </Text>
            </View>

            <View style={styles.resultTile}>
              <Text style={styles.resultLabel}>{t("totalPayment", { defaultValue: "Total payment" })}</Text>
              <Text style={styles.resultValue}>{result ? formatMoney(result.totalPayment) : "--"}</Text>
            </View>

            <View style={styles.resultTile}>
              <Text style={styles.resultLabel}>{t("effectiveMonthlyRate", { defaultValue: "Monthly rate" })}</Text>
              <Text style={styles.resultValue}>
                {result ? `${(result.annualRate / 12).toFixed(3)}%` : "--"}
              </Text>
            </View>
          </View>

          <Text style={styles.noteText}>
            {t("emiNote", {
              defaultValue:
                "Formula used: EMI = P x r x (1+r)^n / ((1+r)^n - 1), where r is monthly interest and n is months.",
            })}
          </Text>
        </View>
      </KeyboardAwareScrollView>

      <CustomAlert
        visible={alertVisible}
        type="warning"
        title={t("invalidInput", { defaultValue: "Invalid input" })}
        message={alertMessage}
        primaryLabel={t("ok", { defaultValue: "OK" })}
        onPrimary={() => setAlertVisible(false)}
      />
    </View>
  );
}
