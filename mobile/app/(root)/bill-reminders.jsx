import { useUser } from "@clerk/clerk-expo";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  RefreshControl,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../context/ThemeContext";
import { useBills } from "../../hooks/useBills";
import { createStyles } from "../../assets/styles/bills.styles";
import { formatCurrencyInr } from "../../lib/localeFormat";
import { CustomAlert } from "../../components/CustomAlert";

const CATEGORIES = ["rent", "credit card", "emi", "utilities", "insurance", "other"];
const RECURRENCES = ["none", "weekly", "monthly", "yearly"];
const WEEK_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

function formatMonthKey(date) {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function formatDateForApi(dateObj) {
  const d = new Date(dateObj);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDateForDisplay(value) {
  if (!value) return "Pick due date";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Pick due date";
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

function formatMonthTitle(date, language) {
  return new Intl.DateTimeFormat(language || "en", {
    month: "long",
    year: "numeric",
  }).format(date);
}

function parseNudgeCsv(value) {
  if (!String(value || "").trim()) return [7, 3, 1, 0];
  const parsed = String(value)
    .split(",")
    .map((item) => Number(String(item).trim()))
    .filter((num) => Number.isInteger(num) && num >= 0 && num <= 30);

  if (parsed.length === 0) return [7, 3, 1, 0];
  return [...new Set(parsed)].sort((a, b) => b - a);
}

function normalizeDaysUntil(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return n;
}

function buildCalendarCells(monthDate, bills) {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);

  const keyCountMap = (Array.isArray(bills) ? bills : []).reduce((acc, bill) => {
    const key = String(bill?.due_date || "").slice(0, 10);
    if (!key) return acc;
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  const cells = [];

  for (let i = 0; i < first.getDay(); i += 1) {
    cells.push({ id: `pad-start-${i}`, muted: true, label: "", dateKey: null, count: 0 });
  }

  for (let day = 1; day <= last.getDate(); day += 1) {
    const date = new Date(year, month, day);
    const key = formatDateForApi(date);
    cells.push({
      id: `day-${key}`,
      muted: false,
      label: String(day),
      dateKey: key,
      count: keyCountMap[key] || 0,
    });
  }

  while (cells.length % 7 !== 0) {
    cells.push({
      id: `pad-end-${cells.length}`,
      muted: true,
      label: "",
      dateKey: null,
      count: 0,
    });
  }

  return cells;
}

export default function BillRemindersScreen() {
  const { user } = useUser();
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [monthDate, setMonthDate] = useState(new Date());
  const [selectedDateKey, setSelectedDateKey] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [editingBillId, setEditingBillId] = useState(null);

  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("rent");
  const [recurrence, setRecurrence] = useState("monthly");
  const [dueDateObj, setDueDateObj] = useState(new Date());
  const [dueDate, setDueDate] = useState(formatDateForApi(new Date()));
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [nudgeCsv, setNudgeCsv] = useState("7,3,1,0");
  const [notes, setNotes] = useState("");

  const [alertVisible, setAlertVisible] = useState(false);
  const [alertType, setAlertType] = useState("warning");
  const [alertTitle, setAlertTitle] = useState("");
  const [alertMessage, setAlertMessage] = useState("");
  const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);
  const [pendingDeleteBill, setPendingDeleteBill] = useState(null);

  const {
    dashboard,
    isLoading,
    isSaving,
    error,
    fetchDashboard,
    createBill,
    updateBill,
    setPaidStatus,
    deleteBill,
  } = useBills(user?.id);

  const showAppAlert = (type, titleText, messageText) => {
    setAlertType(type);
    setAlertTitle(titleText);
    setAlertMessage(messageText);
    setAlertVisible(true);
  };

  const resetForm = useCallback(() => {
    const now = new Date();
    setTitle("");
    setAmount("");
    setCategory("rent");
    setRecurrence("monthly");
    setDueDateObj(now);
    setDueDate(formatDateForApi(now));
    setShowDatePicker(false);
    setNudgeCsv("7,3,1,0");
    setNotes("");
    setEditingBillId(null);
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    fetchDashboard(formatMonthKey(monthDate)).catch(() => {});
  }, [user?.id, monthDate, fetchDashboard]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await fetchDashboard(formatMonthKey(monthDate));
    } finally {
      setRefreshing(false);
    }
  }, [fetchDashboard, monthDate]);

  const handleDueDateChange = (_, selectedDate) => {
    if (Platform.OS === "android") {
      setShowDatePicker(false);
    }
    if (!selectedDate) return;

    setDueDateObj(selectedDate);
    setDueDate(formatDateForApi(selectedDate));
  };

  const handleSaveBill = async () => {
    if (!title.trim()) {
      showAppAlert("warning", "Validation", "Bill title is required.");
      return;
    }

    const parsedAmount = Number(amount || 0);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      showAppAlert("warning", "Validation", "Amount must be zero or more.");
      return;
    }

    if (!dueDate) {
      showAppAlert("warning", "Validation", "Please choose a due date.");
      return;
    }

    const payload = {
      title: title.trim(),
      amount: parsedAmount,
      category,
      recurrence,
      due_date: dueDate,
      nudge_days: parseNudgeCsv(nudgeCsv),
      notes: notes.trim() || null,
    };

    try {
      const saved = editingBillId
        ? await updateBill(editingBillId, payload)
        : await createBill(payload);

      showAppAlert(
        "success",
        "Saved",
        editingBillId
          ? "Bill reminder updated successfully."
          : "Bill reminder created successfully.",
      );

      setMonthDate(new Date(saved?.due_date || Date.now()));
      setSelectedDateKey(String(saved?.due_date || "").slice(0, 10) || null);
      resetForm();
    } catch (err) {
      showAppAlert("error", "Error", err.message || "Failed to save bill reminder.");
    }
  };

  const handleEdit = (bill) => {
    const parsed = bill?.due_date ? new Date(bill.due_date) : new Date();
    const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;

    setEditingBillId(bill.id);
    setTitle(String(bill.title || ""));
    setAmount(String(Number(bill.amount) || 0));
    setCategory(String(bill.category || "other"));
    setRecurrence(String(bill.recurrence || "monthly"));
    setDueDateObj(safeDate);
    setDueDate(formatDateForApi(safeDate));
    setNudgeCsv(
      Array.isArray(bill.nudge_days) && bill.nudge_days.length > 0
        ? bill.nudge_days.join(",")
        : "7,3,1,0",
    );
    setNotes(String(bill.notes || ""));
  };

  const handleTogglePaid = async (bill) => {
    const nextPaid = !Boolean(bill.is_paid);
    try {
      await setPaidStatus(bill.id, nextPaid);
      showAppAlert(
        "success",
        "Updated",
        nextPaid ? "Bill marked paid." : "Bill marked unpaid.",
      );
    } catch (err) {
      showAppAlert("error", "Error", err.message || "Failed to update bill status.");
    }
  };

  const handleDelete = (bill) => {
    setPendingDeleteBill(bill);
    setDeleteConfirmVisible(true);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteBill) return;
    try {
      await deleteBill(pendingDeleteBill.id);

      if (editingBillId === pendingDeleteBill.id) {
        resetForm();
      }

      setDeleteConfirmVisible(false);
      setPendingDeleteBill(null);
      showAppAlert("success", "Deleted", "Bill reminder deleted.");
    } catch (err) {
      setDeleteConfirmVisible(false);
      setPendingDeleteBill(null);
      showAppAlert("error", "Error", err.message || "Failed to delete bill reminder.");
    }
  };

  const moveMonth = (direction) => {
    const next = new Date(monthDate);
    next.setMonth(next.getMonth() + direction);
    setMonthDate(next);
    setSelectedDateKey(null);
  };

  const summary = dashboard?.summary || {
    total_bills: 0,
    due_in_month_count: 0,
    overdue_count: 0,
    due_in_next_7_days: 0,
    due_amount_in_month: 0,
  };

  const bills = Array.isArray(dashboard?.calendar) ? dashboard.calendar : [];
  const upcomingNudges = Array.isArray(dashboard?.upcoming_nudges)
    ? dashboard.upcoming_nudges
    : [];

  const dayFilteredBills = useMemo(() => {
    if (!selectedDateKey) return bills;
    return bills.filter(
      (bill) => String(bill?.due_date || "").slice(0, 10) === selectedDateKey,
    );
  }, [selectedDateKey, bills]);

  const calendarCells = useMemo(
    () => buildCalendarCells(monthDate, bills),
    [monthDate, bills],
  );

  const formatAmount = (value) => formatCurrencyInr(Number(value) || 0, i18n.language);

  const statusForBill = (bill) => {
    if (bill.is_paid) {
      return { label: "Paid", pill: styles.statusPaid, text: styles.statusTextPaid };
    }

    const days = normalizeDaysUntil(bill.days_until_due);
    if (days !== null && days < 0) {
      return {
        label: `Overdue ${Math.abs(days)}d`,
        pill: styles.statusOverdue,
        text: styles.statusTextOverdue,
      };
    }

    if (days === 0) {
      return { label: "Due today", pill: null, text: null };
    }

    if (days !== null && days > 0) {
      return { label: `Due in ${days}d`, pill: null, text: null };
    }

    return { label: "Upcoming", pill: null, text: null };
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>
            {t("billRemindersTitle", { defaultValue: "Bill Reminders" })}
          </Text>
          <Text style={styles.headerSubtitle}>
            {t("billRemindersSubtitle", {
              defaultValue: "Due-date calendar with smart notification nudges",
            })}
          </Text>
        </View>
        <View style={{ width: 22 }} />
      </View>

      <KeyboardAwareScrollView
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

        <View style={styles.card}>
          <Text style={styles.title}>Monthly Snapshot</Text>
          <View style={styles.summaryGrid}>
            <View style={styles.summaryTile}>
              <Text style={styles.summaryLabel}>Due this month</Text>
              <Text style={styles.summaryValue}>{Number(summary.due_in_month_count) || 0}</Text>
            </View>
            <View style={styles.summaryTile}>
              <Text style={styles.summaryLabel}>Overdue</Text>
              <Text style={[styles.summaryValue, { color: colors.expense }]}>
                {Number(summary.overdue_count) || 0}
              </Text>
            </View>
            <View style={styles.summaryTile}>
              <Text style={styles.summaryLabel}>Due in 7 days</Text>
              <Text style={[styles.summaryValue, { color: colors.primary }]}>
                {Number(summary.due_in_next_7_days) || 0}
              </Text>
            </View>
            <View style={styles.summaryTile}>
              <Text style={styles.summaryLabel}>Amount due</Text>
              <Text style={styles.summaryValue}>{formatAmount(summary.due_amount_in_month)}</Text>
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.monthBar}>
            <TouchableOpacity style={styles.monthButton} onPress={() => moveMonth(-1)}>
              <Ionicons name="chevron-back" size={18} color={colors.text} />
            </TouchableOpacity>
            <Text style={styles.monthText}>{formatMonthTitle(monthDate, i18n.language)}</Text>
            <TouchableOpacity style={styles.monthButton} onPress={() => moveMonth(1)}>
              <Ionicons name="chevron-forward" size={18} color={colors.text} />
            </TouchableOpacity>
          </View>

          <View style={styles.weekHeader}>
            {WEEK_LABELS.map((label, idx) => (
              <Text key={`week-${idx}`} style={styles.weekHeaderCell}>
                {label}
              </Text>
            ))}
          </View>

          <View style={styles.calendarGrid}>
            {calendarCells.map((cell) => {
              const selected = selectedDateKey && cell.dateKey === selectedDateKey;
              return (
                <TouchableOpacity
                  key={cell.id}
                  style={[
                    styles.calendarCell,
                    cell.muted && styles.calendarCellMuted,
                    selected && styles.calendarCellSelected,
                  ]}
                  disabled={!cell.dateKey}
                  onPress={() => {
                    if (!cell.dateKey) return;
                    setSelectedDateKey((prev) => (prev === cell.dateKey ? null : cell.dateKey));
                  }}
                >
                  <Text style={styles.calendarDayText}>{cell.label}</Text>
                  {cell.count > 0 ? (
                    <View style={styles.calendarDot}>
                      <Text style={styles.calendarDotText}>{cell.count}</Text>
                    </View>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.title}>
            {editingBillId ? "Edit bill reminder" : "Add bill reminder"}
          </Text>

          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder="Bill title (example: Home rent)"
            placeholderTextColor={colors.textLight}
          />

          <View style={styles.row}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder="Amount"
              placeholderTextColor={colors.textLight}
            />

            <TouchableOpacity
              style={[styles.dateInput, { flex: 1 }]}
              onPress={() => setShowDatePicker(true)}
            >
              <Ionicons name="calendar-outline" size={16} color={colors.textLight} />
              <Text style={styles.dateInputText}>{formatDateForDisplay(dueDateObj)}</Text>
            </TouchableOpacity>
          </View>

          {showDatePicker ? (
            <DateTimePicker
              value={dueDateObj}
              mode="date"
              display="default"
              onChange={handleDueDateChange}
            />
          ) : null}

          <View style={styles.chipRow}>
            {CATEGORIES.map((item) => {
              const active = category === item;
              return (
                <TouchableOpacity
                  key={item}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setCategory(item)}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {item}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.chipRow}>
            {RECURRENCES.map((item) => {
              const active = recurrence === item;
              return (
                <TouchableOpacity
                  key={item}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setRecurrence(item)}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {item}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TextInput
            style={styles.input}
            value={nudgeCsv}
            onChangeText={setNudgeCsv}
            placeholder="Nudge days before due date, comma separated (example: 7,3,1,0)"
            placeholderTextColor={colors.textLight}
          />

          <TextInput
            style={styles.input}
            value={notes}
            onChangeText={setNotes}
            placeholder="Notes (optional)"
            placeholderTextColor={colors.textLight}
          />

          <TouchableOpacity
            style={[styles.addButton, isSaving && { opacity: 0.7 }]}
            onPress={handleSaveBill}
            disabled={isSaving}
          >
            <Ionicons name="notifications-outline" size={16} color={colors.white} />
            <Text style={styles.addButtonText}>
              {editingBillId ? "Update reminder" : "Save reminder"}
            </Text>
          </TouchableOpacity>

          {editingBillId ? (
            <TouchableOpacity style={styles.secondaryButton} onPress={resetForm}>
              <Text style={styles.secondaryButtonText}>Cancel edit</Text>
            </TouchableOpacity>
          ) : null}

          <Text style={styles.billMeta}>
            Tip: nudges are sent at 9:00 AM on each selected day before due date.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.title}>Upcoming nudges</Text>
          {upcomingNudges.length === 0 ? (
            <Text style={styles.emptyText}>No bills due in the next 14 days.</Text>
          ) : (
            upcomingNudges.map((bill) => (
              <View key={`upcoming-${bill.id}`} style={styles.billCard}>
                <View style={styles.billTopRow}>
                  <Text style={styles.billName}>{bill.title}</Text>
                  <Text style={styles.billAmount}>{formatAmount(bill.amount)}</Text>
                </View>
                <Text style={styles.billMeta}>
                  Due {String(bill.due_date).slice(0, 10)} • {bill.category} • nudge days: {Array.isArray(bill.nudge_days) ? bill.nudge_days.join(",") : "7,3,1,0"}
                </Text>
              </View>
            ))
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.title}>
            {selectedDateKey
              ? `Bills due on ${selectedDateKey}`
              : "All bills in selected month"}
          </Text>

          {dayFilteredBills.length === 0 ? (
            <Text style={styles.emptyText}>No bill reminders found for this filter.</Text>
          ) : (
            dayFilteredBills.map((bill) => {
              const status = statusForBill(bill);
              return (
                <View key={bill.id} style={styles.billCard}>
                  <View style={styles.billTopRow}>
                    <Text style={styles.billName}>{bill.title}</Text>
                    <View
                      style={[
                        styles.statusPill,
                        status.pill,
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusText,
                          status.text,
                        ]}
                      >
                        {status.label}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.billAmount}>{formatAmount(bill.amount)}</Text>
                  <Text style={styles.billMeta}>
                    Due: {String(bill.due_date).slice(0, 10)} • {bill.category} • {bill.recurrence}
                  </Text>
                  <Text style={styles.billMeta}>
                    Nudges: {Array.isArray(bill.nudge_days) ? bill.nudge_days.join(",") : "7,3,1,0"}
                  </Text>

                  <View style={styles.actionsRow}>
                    <TouchableOpacity
                      style={[
                        styles.actionButton,
                        styles.paidActionButton,
                        styles.paidActionButtonWide,
                      ]}
                      onPress={() => handleTogglePaid(bill)}
                    >
                      <Ionicons name={bill.is_paid ? "close-circle-outline" : "checkmark-circle-outline"} size={14} color={colors.income} />
                      <Text
                        style={styles.paidActionText}
                        numberOfLines={1}
                        ellipsizeMode="tail"
                      >
                        {bill.is_paid ? "Mark unpaid" : "Mark paid"}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.actionButton, styles.compactActionButton]}
                      onPress={() => handleEdit(bill)}
                    >
                      <Ionicons name="create-outline" size={14} color={colors.text} />
                      <Text style={styles.actionText} numberOfLines={1}>
                        Edit
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.actionButton,
                        styles.deleteActionButton,
                        styles.compactActionButton,
                      ]}
                      onPress={() => handleDelete(bill)}
                    >
                      <Ionicons name="trash-outline" size={14} color={colors.expense} />
                      <Text style={styles.deleteActionText} numberOfLines={1}>
                        Delete
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
          )}
        </View>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}
      </KeyboardAwareScrollView>

      <CustomAlert
        visible={alertVisible}
        type={alertType}
        title={alertTitle}
        message={alertMessage}
        primaryLabel={t("ok", { defaultValue: "OK" })}
        onPrimary={() => setAlertVisible(false)}
      />

      <CustomAlert
        visible={deleteConfirmVisible}
        type="error"
        title="Delete bill reminder"
        message="Are you sure you want to delete this bill reminder?"
        primaryLabel="Delete"
        secondaryLabel={t("cancel", { defaultValue: "Cancel" })}
        onPrimary={handleConfirmDelete}
        onSecondary={() => {
          setDeleteConfirmVisible(false);
          setPendingDeleteBill(null);
        }}
      />
    </View>
  );
}
