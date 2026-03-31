import { useUser } from "@clerk/clerk-expo";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  RefreshControl,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { useFixedDeposits } from "../../hooks/useFixedDeposits";
import { createStyles } from "../../assets/styles/fd.styles";
import { useTranslation } from "react-i18next";
import { formatCurrencyInr } from "../../lib/localeFormat";
import { CustomAlert } from "../../components/CustomAlert";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view";

function formatCurrency(value, language) {
  const n = Number(value);
  const safe = Number.isFinite(n) ? n : 0;
  return formatCurrencyInr(safe, language);
}

function formatDateForApi(date) {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDateForDisplay(dateValue) {
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return "--/--/----";
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

function addMonths(dateValue, monthsToAdd) {
  const base = new Date(dateValue);
  if (Number.isNaN(base.getTime())) return null;
  const out = new Date(base);
  out.setMonth(out.getMonth() + Number(monthsToAdd || 0));
  return out;
}

function computeEmi(principal, annualRate, months) {
  const p = Number(principal);
  const annual = Number(annualRate);
  const n = Number(months);

  if (!Number.isFinite(p) || p <= 0) return null;
  if (!Number.isFinite(annual) || annual < 0) return null;
  if (!Number.isFinite(n) || n <= 0) return null;

  const r = annual / 12 / 100;
  const emi =
    r === 0
      ? p / n
      : (p * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);

  const totalPayment = emi * n;
  const totalInterest = totalPayment - p;

  return {
    emi,
    totalPayment,
    totalInterest,
    monthlyRate: annual / 12,
  };
}

function statusPalette(colors, status, t) {
  if (status === "matured") {
    return {
      bg: `${colors.expense}1A`,
      text: colors.expense,
      label: t("fdStatusMatured", { defaultValue: "Matured" }),
    };
  }
  if (status === "upcoming") {
    return {
      bg: `${colors.primary}1A`,
      text: colors.primary,
      label: t("fdStatusUpcoming", { defaultValue: "Upcoming" }),
    };
  }
  return {
    bg: `${colors.income}1A`,
    text: colors.income,
    label: t("fdStatusActive", { defaultValue: "Active" }),
  };
}

export default function FixedDepositsScreen() {
  const { t, i18n } = useTranslation();
  const { user } = useUser();
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const scrollRef = useRef(null);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedFdId, setSelectedFdId] = useState(null);
  const [recommendationBundle, setRecommendationBundle] = useState(null);
  const [editingFdId, setEditingFdId] = useState(null);

  const [bankName, setBankName] = useState("");
  const [principal, setPrincipal] = useState("");
  const [annualRate, setAnnualRate] = useState("");
  const [startDateObj, setStartDateObj] = useState(new Date());
  const [startDate, setStartDate] = useState(formatDateForApi(new Date()));
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [tenureMonths, setTenureMonths] = useState("");
  const [validationAlertVisible, setValidationAlertVisible] = useState(false);
  const [validationAlertMessage, setValidationAlertMessage] = useState("");
  const [saveAlertVisible, setSaveAlertVisible] = useState(false);
  const [saveAlertMessage, setSaveAlertMessage] = useState("");
  const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);
  const [pendingDeleteFd, setPendingDeleteFd] = useState(null);
  const [emiPrincipal, setEmiPrincipal] = useState("");
  const [emiRate, setEmiRate] = useState("");
  const [emiMonths, setEmiMonths] = useState("");
  const [emiResult, setEmiResult] = useState(null);
  const [emiAlertVisible, setEmiAlertVisible] = useState(false);
  const [emiAlertMessage, setEmiAlertMessage] = useState("");

  const {
    dashboard,
    isLoading,
    isSaving,
    error,
    fetchDashboard,
    createDeposit,
    updateDeposit,
    deleteDeposit,
    fetchRateComparison,
    fetchRecommendations,
  } = useFixedDeposits(user?.id);

  useEffect(() => {
    if (user?.id) {
      fetchDashboard().catch(() => {});
    }
  }, [user?.id, fetchDashboard]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await fetchDashboard();
    } finally {
      setRefreshing(false);
    }
  }, [fetchDashboard]);

  const resetForm = useCallback(() => {
    setBankName("");
    setPrincipal("");
    setAnnualRate("");
    const nextDate = new Date();
    setStartDateObj(nextDate);
    setStartDate(formatDateForApi(nextDate));
    setTenureMonths("");
    setEditingFdId(null);
  }, []);

  const handleAddFd = async () => {
    const p = Number(principal);
    const r = Number(annualRate);
    const tenure = Number(tenureMonths);

    if (!bankName.trim()) {
      setValidationAlertMessage(
        t("fdBankNameRequired", { defaultValue: "Bank name is required." }),
      );
      setValidationAlertVisible(true);
      return;
    }
    if (!Number.isFinite(p) || p <= 0) {
      setValidationAlertMessage(
        t("fdPrincipalPositive", { defaultValue: "Principal must be a positive number." }),
      );
      setValidationAlertVisible(true);
      return;
    }
    if (!Number.isFinite(r) || r < 0) {
      setValidationAlertMessage(
        t("fdAnnualRateValid", { defaultValue: "Annual rate must be a valid number." }),
      );
      setValidationAlertVisible(true);
      return;
    }
    if (!Number.isFinite(tenure) || tenure <= 0) {
      setValidationAlertMessage(
        t("fdTenurePositive", { defaultValue: "Tenure must be a positive month count." }),
      );
      setValidationAlertVisible(true);
      return;
    }
    if (!startDate) {
      setValidationAlertMessage(
        t("fdSelectStartDate", { defaultValue: "Please select a start date." }),
      );
      setValidationAlertVisible(true);
      return;
    }

    try {
      const payload = {
        bank_name: bankName.trim(),
        principal: p,
        annual_rate: r,
        start_date: startDate,
        tenure_months: tenure,
      };

      if (editingFdId) {
        await updateDeposit(editingFdId, payload);
        setSaveAlertMessage(
          t("fdUpdatedSuccess", { defaultValue: "Fixed deposit updated successfully." }),
        );
      } else {
        await createDeposit(payload);
        setSaveAlertMessage(
          t("fdAddedSuccess", { defaultValue: "Fixed deposit added successfully." }),
        );
      }

      setSaveAlertVisible(true);
      resetForm();
    } catch (err) {
      Alert.alert(
        t("saveFailed", { defaultValue: "Save failed" }),
        err.message || t("fdSaveFailed", { defaultValue: "Unable to save fixed deposit." }),
      );
    }
  };

  const handleStartEdit = (fd) => {
    const parsedDate = fd?.start_date ? new Date(fd.start_date) : new Date();
    const safeDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

    setEditingFdId(fd.id);
    setBankName(String(fd.bank_name || ""));
    setPrincipal(String(Number(fd.principal) || ""));
    setAnnualRate(String(Number(fd.annual_rate) || ""));
    setTenureMonths(String(Number(fd.tenure_months) || ""));
    setStartDateObj(safeDate);
    setStartDate(formatDateForApi(safeDate));
  };

  const handleDeleteFd = (fd) => {
    setPendingDeleteFd(fd);
    setDeleteConfirmVisible(true);
  };

  const handleConfirmDeleteFd = async () => {
    if (!pendingDeleteFd) return;

    try {
      await deleteDeposit(pendingDeleteFd.id);
      if (editingFdId === pendingDeleteFd.id) {
        resetForm();
      }
      if (selectedFdId === pendingDeleteFd.id) {
        setSelectedFdId(null);
        setRecommendationBundle(null);
      }
      setDeleteConfirmVisible(false);
      setPendingDeleteFd(null);
    } catch (err) {
      setDeleteConfirmVisible(false);
      setPendingDeleteFd(null);
      Alert.alert(
        t("error", { defaultValue: "Error" }),
        err.message || t("fdDeleteFailed", { defaultValue: "Failed to delete fixed deposit." }),
      );
    }
  };

  const handleShowRecommendations = async (fdId) => {
    try {
      setSelectedFdId(fdId);
      const [comparison, recommendations] = await Promise.all([
        fetchRateComparison(fdId),
        fetchRecommendations(fdId),
      ]);

      setRecommendationBundle({
        comparison,
        recommendations,
      });

      setTimeout(() => {
        const scroll = scrollRef.current;
        if (!scroll) return;

        if (typeof scroll.scrollToEnd === "function") {
          scroll.scrollToEnd({ animated: true });
          return;
        }

        if (typeof scroll.scrollToPosition === "function") {
          scroll.scrollToPosition(0, 10000, true);
        }
      }, 120);
    } catch (err) {
      Alert.alert(
        t("error", { defaultValue: "Error" }),
        err.message || t("fdRecommendationsFailed", { defaultValue: "Failed to get recommendations." }),
      );
    }
  };

  const handleCalculateEmi = () => {
    const result = computeEmi(emiPrincipal, emiRate, emiMonths);
    if (!result) {
      setEmiAlertMessage(
        t("emiValidation", {
          defaultValue: "Enter valid loan amount, annual interest rate, and tenure in months.",
        }),
      );
      setEmiAlertVisible(true);
      return;
    }

    setEmiResult(result);
  };

  const handleResetEmi = () => {
    setEmiPrincipal("");
    setEmiRate("");
    setEmiMonths("");
    setEmiResult(null);
  };

  const summary = dashboard?.summary;
  const deposits = Array.isArray(dashboard?.deposits) ? dashboard.deposits : [];

  const handleStartDateChange = (_, selectedDate) => {
    if (Platform.OS === "android") {
      setShowDatePicker(false);
    }

    if (!selectedDate) return;

    setStartDateObj(selectedDate);
    setStartDate(formatDateForApi(selectedDate));
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>{t("fixedDeposits", { defaultValue: "Fixed Deposits" })}</Text>
          <Text style={styles.headerSubtitle}>
            {t("fdSubtitle", {
              defaultValue: "Maturity tracking, rate comparison, and reinvestment plans",
            })}
          </Text>
        </View>
        <View style={{ width: 22 }} />
      </View>

      <KeyboardAwareScrollView
        innerRef={(ref) => {
          scrollRef.current = ref;
        }}
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        enableOnAndroid
        extraScrollHeight={90}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {isLoading && !refreshing ? (
          <ActivityIndicator size="large" color={colors.primary} />
        ) : null}

        {summary ? (
          <View style={styles.summaryCard}>
            <Text style={styles.summaryTitle}>{t("fdPortfolioSnapshot", { defaultValue: "Portfolio Snapshot" })}</Text>
            <View style={styles.summaryGrid}>
              <View style={styles.summaryTile}>
                <Text style={styles.summaryTileLabel}>{t("fdTotalPrincipal", { defaultValue: "Total principal" })}</Text>
                <Text style={styles.summaryTileValue}>{formatCurrency(summary.total_principal, i18n.language)}</Text>
              </View>
              <View style={styles.summaryTile}>
                <Text style={styles.summaryTileLabel}>{t("fdProjectedMaturity", { defaultValue: "Projected maturity" })}</Text>
                <Text style={styles.summaryTileValue}>
                  {formatCurrency(summary.total_projected_maturity, i18n.language)}
                </Text>
              </View>
              <View style={styles.summaryTile}>
                <Text style={styles.summaryTileLabel}>{t("fdUpcoming30Days", { defaultValue: "Upcoming in 30 days" })}</Text>
                <Text style={styles.summaryTileValue}>{summary.upcoming_count}</Text>
              </View>
              <View style={styles.summaryTile}>
                <Text style={styles.summaryTileLabel}>{t("fdMatured", { defaultValue: "Matured" })}</Text>
                <Text style={styles.summaryTileValue}>{summary.matured_count}</Text>
              </View>
            </View>
          </View>
        ) : null}

        <View style={styles.addCard}>
          <Text style={styles.addCardTitle}>
            {editingFdId
              ? t("fdEditDeposit", { defaultValue: "Edit fixed deposit" })
              : t("fdAddNew", { defaultValue: "Add new FD" })}
          </Text>
          <TextInput
            style={styles.input}
            value={bankName}
            onChangeText={setBankName}
            placeholder={t("fdBankName", { defaultValue: "Bank name" })}
            placeholderTextColor={colors.textLight}
          />
          <View style={styles.row}>
            <TextInput
              style={styles.input}
              value={principal}
              onChangeText={setPrincipal}
              keyboardType="decimal-pad"
              placeholder={t("fdPrincipal", { defaultValue: "Principal" })}
              placeholderTextColor={colors.textLight}
            />
            <TextInput
              style={styles.input}
              value={annualRate}
              onChangeText={setAnnualRate}
              keyboardType="decimal-pad"
              placeholder={t("fdRatePercent", { defaultValue: "Rate %" })}
              placeholderTextColor={colors.textLight}
            />
          </View>
          <View style={styles.row}>
            <TouchableOpacity
              style={styles.dateInput}
              onPress={() => setShowDatePicker(true)}
            >
              <Ionicons name="calendar-outline" size={16} color={colors.textLight} />
              <Text style={styles.dateInputText}>{formatDateForDisplay(startDateObj)}</Text>
            </TouchableOpacity>
            <TextInput
              style={styles.input}
              value={tenureMonths}
              onChangeText={setTenureMonths}
              keyboardType="number-pad"
              placeholder={t("fdTenureMonths", { defaultValue: "Tenure months" })}
              placeholderTextColor={colors.textLight}
            />
          </View>
          {showDatePicker ? (
            <DateTimePicker
              value={startDateObj}
              mode="date"
              display="default"
              onChange={handleStartDateChange}
            />
          ) : null}
          <TouchableOpacity
            style={[styles.addButton, isSaving ? { opacity: 0.7 } : null]}
            onPress={handleAddFd}
            disabled={isSaving}
          >
            <Text style={styles.addButtonText}>
              {isSaving
                ? t("saving", { defaultValue: "Saving..." })
                : editingFdId
                ? t("fdUpdateFixedDeposit", { defaultValue: "Update fixed deposit" })
                : t("fdSaveFixedDeposit", { defaultValue: "Save fixed deposit" })}
            </Text>
          </TouchableOpacity>
          {editingFdId ? (
            <TouchableOpacity style={styles.secondaryButton} onPress={resetForm}>
              <Text style={styles.secondaryButtonText}>
                {t("cancel", { defaultValue: "Cancel" })}
              </Text>
            </TouchableOpacity>
          ) : null}
          {error ? <Text style={styles.errorText}>{error}</Text> : null}
        </View>

        <View style={styles.emiCard}>
          <Text style={styles.addCardTitle}>{t("emiCalculator", { defaultValue: "EMI Calculator" })}</Text>
          <Text style={styles.emiHintText}>
            {t("emiInlineHint", {
              defaultValue: "Quickly estimate monthly EMI, total interest, and total payment.",
            })}
          </Text>

          <TextInput
            style={styles.input}
            value={emiPrincipal}
            onChangeText={setEmiPrincipal}
            keyboardType="decimal-pad"
            placeholder={t("loanAmount", { defaultValue: "Loan amount" })}
            placeholderTextColor={colors.textLight}
          />

          <View style={styles.row}>
            <TextInput
              style={styles.input}
              value={emiRate}
              onChangeText={setEmiRate}
              keyboardType="decimal-pad"
              placeholder={t("annualInterestPercent", { defaultValue: "Annual interest %" })}
              placeholderTextColor={colors.textLight}
            />
            <TextInput
              style={styles.input}
              value={emiMonths}
              onChangeText={setEmiMonths}
              keyboardType="number-pad"
              placeholder={t("tenureMonths", { defaultValue: "Tenure (months)" })}
              placeholderTextColor={colors.textLight}
            />
          </View>

          <View style={styles.row}>
            <TouchableOpacity style={[styles.addButton, styles.emiActionButton]} onPress={handleCalculateEmi}>
              <Ionicons name="calculator-outline" size={16} color={colors.white} />
              <Text style={styles.addButtonText}>{t("calculateEmi", { defaultValue: "Calculate EMI" })}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.secondaryButton, styles.emiActionButton]} onPress={handleResetEmi}>
              <Ionicons name="refresh-outline" size={16} color={colors.text} />
              <Text style={styles.secondaryButtonText}>{t("reset", { defaultValue: "Reset" })}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.emiResultGrid}>
            <View style={styles.emiResultTile}>
              <Text style={styles.summaryTileLabel}>{t("monthlyEmi", { defaultValue: "Monthly EMI" })}</Text>
              <Text style={[styles.summaryTileValue, { color: colors.primary }]}>
                {emiResult ? formatCurrency(emiResult.emi, i18n.language) : "--"}
              </Text>
            </View>
            <View style={styles.emiResultTile}>
              <Text style={styles.summaryTileLabel}>{t("totalInterest", { defaultValue: "Total interest" })}</Text>
              <Text style={[styles.summaryTileValue, { color: colors.expense }]}>
                {emiResult ? formatCurrency(emiResult.totalInterest, i18n.language) : "--"}
              </Text>
            </View>
            <View style={styles.emiResultTile}>
              <Text style={styles.summaryTileLabel}>{t("totalPayment", { defaultValue: "Total payment" })}</Text>
              <Text style={styles.summaryTileValue}>
                {emiResult ? formatCurrency(emiResult.totalPayment, i18n.language) : "--"}
              </Text>
            </View>
            <View style={styles.emiResultTile}>
              <Text style={styles.summaryTileLabel}>{t("effectiveMonthlyRate", { defaultValue: "Monthly rate" })}</Text>
              <Text style={styles.summaryTileValue}>
                {emiResult ? `${Number(emiResult.monthlyRate).toFixed(3)}%` : "--"}
              </Text>
            </View>
          </View>
        </View>

        <Text style={styles.sectionTitle}>{t("fdYourDeposits", { defaultValue: "Your deposits" })}</Text>
        {deposits.length === 0 ? (
          <Text style={styles.emptyText}>
            {t("fdNoDeposits", { defaultValue: "No fixed deposits yet. Add your first one above." })}
          </Text>
        ) : (
          deposits.map((fd) => {
            const palette = statusPalette(colors, fd.maturity_status, t);
            const dayLabel =
              fd.days_to_maturity === null
                ? t("fdNoMaturityInfo", { defaultValue: "No maturity info" })
                : fd.days_to_maturity < 0
                ? t("fdMaturedDaysAgo", {
                    defaultValue: "Matured {{days}} day(s) ago",
                    days: Math.abs(fd.days_to_maturity),
                  })
                : t("fdMaturesInDays", {
                    defaultValue: "Matures in {{days}} day(s)",
                    days: fd.days_to_maturity,
                  });

            return (
              <View key={fd.id} style={styles.fdCard}>
                <View style={styles.fdTopRow}>
                  <Text style={styles.fdName}>{fd.fd_name || fd.bank_name}</Text>
                  <View style={[styles.statusPill, { backgroundColor: palette.bg }]}>
                    <Text style={[styles.statusText, { color: palette.text }]}>{palette.label}</Text>
                  </View>
                </View>
                <Text style={styles.fdMeta}>{fd.bank_name}</Text>
                <Text style={styles.fdMeta}>
                  {t("fdMonthsAtRate", {
                    defaultValue: "{{months}} months at {{rate}}%",
                    months: fd.tenure_months,
                    rate: fd.annual_rate,
                  })}
                </Text>
                <Text style={styles.fdMeta}>{dayLabel}</Text>
                <Text style={styles.fdAmount}>
                  {t("fdPrincipal", { defaultValue: "Principal" })}: {formatCurrency(fd.principal, i18n.language)} | {t("fdMaturity", { defaultValue: "Maturity" })}: {formatCurrency(fd.maturity_amount, i18n.language)}
                </Text>
                <View style={styles.actionsRow}>
                  <TouchableOpacity
                    style={[styles.actionChip, styles.recommendationButton]}
                    onPress={() => handleShowRecommendations(fd.id)}
                  >
                    <Ionicons name="flash-outline" size={14} color={colors.primary} />
                    <Text style={styles.actionText}>
                      {t("fdGetRecommendations", { defaultValue: "Get recommendations" })}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionChip, styles.editButton]}
                    onPress={() => handleStartEdit(fd)}
                  >
                    <Ionicons name="create-outline" size={14} color={colors.primary} />
                    <Text style={styles.actionText}>{t("edit", { defaultValue: "Edit" })}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionChip, styles.deleteActionButton]}
                    onPress={() => handleDeleteFd(fd)}
                  >
                    <Ionicons name="trash-outline" size={14} color={colors.expense} />
                    <Text style={styles.deleteActionText}>{t("delete", { defaultValue: "Delete" })}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}

        {recommendationBundle && selectedFdId ? (
          <View style={styles.recommendationsCard}>
            <Text style={styles.recommendationTitle}>
              {t("fdReinvestmentRecommendations", { defaultValue: "Reinvestment recommendations" })}
            </Text>
            <Text style={styles.recommendationMeta}>
              {t("fdGeneratedOn", { defaultValue: "Generated on" })}: {formatDateForDisplay(recommendationBundle?.recommendations?.generated_at || new Date())}
            </Text>
            {recommendationBundle?.comparison?.benchmark ? (
              <Text style={styles.recommendationText}>
                {t("fdBestComparableRate", { defaultValue: "Best comparable rate" })}: {recommendationBundle.comparison.benchmark.annual_rate}% {t("fdAt", { defaultValue: "at" })}{" "}
                {recommendationBundle.comparison.benchmark.bank_name}
              </Text>
            ) : null}
            {recommendationBundle?.recommendations?.recommendations?.map((item) => (
              <View key={item.strategy} style={styles.recommendationItem}>
                <Text style={styles.recommendationName}>{item.title}</Text>
                <Text style={styles.recommendationText}>{item.reason}</Text>
                {Number.isFinite(Number(item.tenure_months)) ? (
                  <Text style={styles.recommendationMeta}>
                    {t("fdProjectedDate", { defaultValue: "Projected date" })}: {formatDateForDisplay(addMonths(new Date(), Number(item.tenure_months)))}
                  </Text>
                ) : null}
                <Text style={styles.recommendationText}>
                  {t("fdProjectedMaturity", { defaultValue: "Projected maturity" })}: {formatCurrency(item.projected_maturity_amount, i18n.language)}
                </Text>
                <Text style={styles.recommendationGain}>
                  {t("fdGainVsCurrent", { defaultValue: "Gain vs current" })}: {formatCurrency(item.gain_vs_current, i18n.language)}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </KeyboardAwareScrollView>

      <CustomAlert
        visible={validationAlertVisible}
        type="warning"
        title={t("validation", { defaultValue: "Validation" })}
        message={validationAlertMessage}
        primaryLabel={t("ok", { defaultValue: "OK" })}
        onPrimary={() => setValidationAlertVisible(false)}
      />

      <CustomAlert
        visible={saveAlertVisible}
        type="success"
        title={t("saved", { defaultValue: "Saved" })}
        message={saveAlertMessage}
        primaryLabel={t("ok", { defaultValue: "OK" })}
        onPrimary={() => setSaveAlertVisible(false)}
      />

      <CustomAlert
        visible={deleteConfirmVisible}
        type="warning"
        title={t("fdDeleteTitle", { defaultValue: "Delete fixed deposit?" })}
        message={t("fdDeleteMessage", {
          defaultValue: "This fixed deposit will be removed permanently.",
        })}
        primaryLabel={t("delete", { defaultValue: "Delete" })}
        secondaryLabel={t("cancel", { defaultValue: "Cancel" })}
        onPrimary={handleConfirmDeleteFd}
        onSecondary={() => {
          setDeleteConfirmVisible(false);
          setPendingDeleteFd(null);
        }}
      />

      <CustomAlert
        visible={emiAlertVisible}
        type="warning"
        title={t("validation", { defaultValue: "Validation" })}
        message={emiAlertMessage}
        primaryLabel={t("ok", { defaultValue: "OK" })}
        onPrimary={() => setEmiAlertVisible(false)}
      />
    </View>
  );
}
