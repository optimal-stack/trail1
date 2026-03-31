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
import { useGoals } from "../../hooks/useGoals";
import { createStyles } from "../../assets/styles/goals.styles";
import { formatCurrencyInr, formatPercentValue } from "../../lib/localeFormat";
import { CustomAlert } from "../../components/CustomAlert";

const GOAL_TYPES = [
  { id: "vacation", label: "Vacation" },
  { id: "emergency", label: "Emergency Fund" },
  { id: "gadgets", label: "Gadgets" },
  { id: "custom", label: "Custom" },
];

export default function GoalsScreen() {
  const { user } = useUser();
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [refreshing, setRefreshing] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState(null);

  const [name, setName] = useState("");
  const [goalType, setGoalType] = useState("vacation");
  const [targetAmount, setTargetAmount] = useState("");
  const [savedAmount, setSavedAmount] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [targetDateObj, setTargetDateObj] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [notes, setNotes] = useState("");

  const [contributionInputs, setContributionInputs] = useState({});

  const [alertVisible, setAlertVisible] = useState(false);
  const [alertType, setAlertType] = useState("warning");
  const [alertTitle, setAlertTitle] = useState("");
  const [alertMessage, setAlertMessage] = useState("");
  const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);
  const [pendingDeleteGoal, setPendingDeleteGoal] = useState(null);

  const {
    dashboard,
    isLoading,
    isSaving,
    error,
    fetchGoals,
    createGoal,
    updateGoal,
    addContribution,
    deleteGoal,
  } = useGoals(user?.id);

  useEffect(() => {
    if (user?.id) {
      fetchGoals().catch(() => {});
    }
  }, [user?.id, fetchGoals]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await fetchGoals();
    } finally {
      setRefreshing(false);
    }
  }, [fetchGoals]);

  const formatDateForApi = (dateObj) => {
    const d = new Date(dateObj);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const formatDateForDisplay = (dateValue) => {
    if (!dateValue) {
      return t("pickTargetDate", { defaultValue: "Pick target date (optional)" });
    }
    const d = new Date(dateValue);
    if (Number.isNaN(d.getTime())) {
      return t("pickTargetDate", { defaultValue: "Pick target date (optional)" });
    }
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const resetForm = useCallback(() => {
    setName("");
    setGoalType("vacation");
    setTargetAmount("");
    setSavedAmount("");
    setTargetDate("");
    setTargetDateObj(new Date());
    setShowDatePicker(false);
    setNotes("");
    setEditingGoalId(null);
  }, []);

  const showAppAlert = (type, title, message) => {
    setAlertType(type);
    setAlertTitle(title);
    setAlertMessage(message);
    setAlertVisible(true);
  };

  const showWarn = (title, message) => showAppAlert("warning", title, message);

  const handleTargetDateChange = (_, selectedDate) => {
    if (Platform.OS === "android") {
      setShowDatePicker(false);
    }

    if (!selectedDate) return;

    setTargetDateObj(selectedDate);
    setTargetDate(formatDateForApi(selectedDate));
  };

  const handleSaveGoal = async () => {
    const target = Number(targetAmount);
    const saved = savedAmount === "" ? 0 : Number(savedAmount);

    if (!name.trim()) {
      showWarn(
        t("validation", { defaultValue: "Validation" }),
        t("goalNameRequired", { defaultValue: "Goal name is required." }),
      );
      return;
    }
    if (!Number.isFinite(target) || target <= 0) {
      showWarn(
        t("validation", { defaultValue: "Validation" }),
        t("goalTargetPositive", {
          defaultValue: "Target amount must be a positive number.",
        }),
      );
      return;
    }
    if (!Number.isFinite(saved) || saved < 0) {
      showWarn(
        t("validation", { defaultValue: "Validation" }),
        t("goalSavedPositive", {
          defaultValue: "Saved amount must be zero or more.",
        }),
      );
      return;
    }

    const payload = {
      name: name.trim(),
      goal_type: goalType,
      target_amount: target,
      saved_amount: saved,
      target_date: targetDate.trim() || null,
      notes: notes.trim() || null,
    };

    try {
      if (editingGoalId) {
        await updateGoal(editingGoalId, payload);
        showAppAlert(
          "success",
          t("saved", { defaultValue: "Saved" }),
          t("goalUpdatedSuccess", { defaultValue: "Savings goal updated successfully." }),
        );
      } else {
        await createGoal(payload);
        showAppAlert(
          "success",
          t("saved", { defaultValue: "Saved" }),
          t("goalCreatedSuccess", { defaultValue: "Savings goal created successfully." }),
        );
      }
      resetForm();
    } catch (err) {
      showAppAlert(
        "error",
        t("error", { defaultValue: "Error" }),
        err.message || t("saveFailed", { defaultValue: "Save failed" }),
      );
    }
  };

  const handleEdit = (goal) => {
    setEditingGoalId(goal.id);
    setName(String(goal.name || ""));
    setGoalType(String(goal.goal_type || "custom").toLowerCase());
    setTargetAmount(String(Number(goal.target_amount) || ""));
    setSavedAmount(String(Number(goal.saved_amount) || ""));
    const goalDate = goal.target_date ? String(goal.target_date).slice(0, 10) : "";
    setTargetDate(goalDate);
    setTargetDateObj(goalDate ? new Date(goalDate) : new Date());
    setNotes(String(goal.notes || ""));
  };

  const handleDelete = (goal) => {
    setPendingDeleteGoal(goal);
    setDeleteConfirmVisible(true);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteGoal) return;

    try {
      await deleteGoal(pendingDeleteGoal.id);
      if (editingGoalId === pendingDeleteGoal.id) {
        resetForm();
      }
      setDeleteConfirmVisible(false);
      setPendingDeleteGoal(null);
      showAppAlert(
        "success",
        t("deleted", { defaultValue: "Deleted" }),
        t("goalDeletedSuccess", { defaultValue: "Savings goal deleted successfully." }),
      );
    } catch (err) {
      setDeleteConfirmVisible(false);
      setPendingDeleteGoal(null);
      showAppAlert(
        "error",
        t("error", { defaultValue: "Error" }),
        err.message || t("deleteFailed", { defaultValue: "Failed to delete" }),
      );
    }
  };

  const handleAddContribution = async (goal) => {
    const raw = contributionInputs[goal.id] || "";
    const amount = Number(raw);

    if (!Number.isFinite(amount) || amount <= 0) {
      showWarn(
        t("validation", { defaultValue: "Validation" }),
        t("goalContributionPositive", {
          defaultValue: "Enter a positive contribution amount.",
        }),
      );
      return;
    }

    try {
      await addContribution(goal.id, amount);
      setContributionInputs((prev) => ({ ...prev, [goal.id]: "" }));
      showAppAlert(
        "success",
        t("saved", { defaultValue: "Saved" }),
        t("goalContributionSuccess", { defaultValue: "Contribution added successfully." }),
      );
    } catch (err) {
      showAppAlert(
        "error",
        t("error", { defaultValue: "Error" }),
        err.message || t("saveFailed", { defaultValue: "Save failed" }),
      );
    }
  };

  const summary = dashboard?.summary || {
    total_target: 0,
    total_saved: 0,
    remaining: 0,
    active_count: 0,
    completed_count: 0,
  };
  const goals = Array.isArray(dashboard?.goals) ? dashboard.goals : [];

  const formatMoney = (value) => formatCurrencyInr(Number(value) || 0, i18n.language);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>{t("goalsTracker", { defaultValue: "Savings Goals" })}</Text>
          <Text style={styles.headerSubtitle}>
            {t("goalsSubtitle", {
              defaultValue: "Track vacation, emergency fund, gadgets and more",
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
          <Text style={styles.title}>{t("goalPortfolio", { defaultValue: "Goals Snapshot" })}</Text>
          <View style={styles.summaryGrid}>
            <View style={styles.summaryTile}>
              <Text style={styles.summaryLabel}>{t("target", { defaultValue: "Target" })}</Text>
              <Text style={styles.summaryValue}>{formatMoney(summary.total_target)}</Text>
            </View>
            <View style={styles.summaryTile}>
              <Text style={styles.summaryLabel}>{t("saved", { defaultValue: "Saved" })}</Text>
              <Text style={[styles.summaryValue, { color: colors.income }]}>{formatMoney(summary.total_saved)}</Text>
            </View>
            <View style={styles.summaryTile}>
              <Text style={styles.summaryLabel}>{t("remaining", { defaultValue: "Remaining" })}</Text>
              <Text style={[styles.summaryValue, { color: colors.expense }]}>{formatMoney(summary.remaining)}</Text>
            </View>
            <View style={styles.summaryTile}>
              <Text style={styles.summaryLabel}>{t("completion", { defaultValue: "Completion" })}</Text>
              <Text style={styles.summaryValue}>
                {summary.total_target > 0
                  ? formatPercentValue((Number(summary.total_saved) / Number(summary.total_target)) * 100, i18n.language)
                  : "0%"}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.title}>
            {editingGoalId
              ? t("editGoal", { defaultValue: "Edit goal" })
              : t("addGoal", { defaultValue: "Add goal" })}
          </Text>

          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder={t("goalName", { defaultValue: "Goal name" })}
            placeholderTextColor={colors.textLight}
          />

          <View style={styles.goalTypeRow}>
            {GOAL_TYPES.map((item) => {
              const active = goalType === item.id;
              return (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.goalTypePill, active && styles.goalTypePillActive]}
                  onPress={() => setGoalType(item.id)}
                >
                  <Text style={[styles.goalTypeText, active && styles.goalTypeTextActive]}>
                    {t(`goalType${item.id}`, { defaultValue: item.label })}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.row}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              value={targetAmount}
              onChangeText={setTargetAmount}
              keyboardType="decimal-pad"
              placeholder={t("targetAmount", { defaultValue: "Target amount" })}
              placeholderTextColor={colors.textLight}
            />
            <TextInput
              style={[styles.input, { flex: 1 }]}
              value={savedAmount}
              onChangeText={setSavedAmount}
              keyboardType="decimal-pad"
              placeholder={t("savedSoFar", { defaultValue: "Saved so far" })}
              placeholderTextColor={colors.textLight}
            />
          </View>

          <TouchableOpacity
            style={styles.dateInput}
            onPress={() => setShowDatePicker(true)}
          >
            <Ionicons name="calendar-outline" size={16} color={colors.textLight} />
            <Text style={styles.dateInputText}>{formatDateForDisplay(targetDate ? targetDateObj : null)}</Text>
          </TouchableOpacity>

          {showDatePicker ? (
            <DateTimePicker
              value={targetDateObj}
              mode="date"
              display="default"
              onChange={handleTargetDateChange}
            />
          ) : null}

          <TextInput
            style={styles.input}
            value={notes}
            onChangeText={setNotes}
            placeholder={t("notesOptional", { defaultValue: "Notes (optional)" })}
            placeholderTextColor={colors.textLight}
          />

          <TouchableOpacity
            style={[styles.addButton, isSaving ? { opacity: 0.7 } : null]}
            onPress={handleSaveGoal}
            disabled={isSaving}
          >
            <Ionicons name="flag-outline" size={16} color={colors.white} />
            <Text style={styles.addButtonText}>
              {isSaving
                ? t("saving", { defaultValue: "Saving..." })
                : editingGoalId
                ? t("updateGoal", { defaultValue: "Update goal" })
                : t("saveGoal", { defaultValue: "Save goal" })}
            </Text>
          </TouchableOpacity>

          {editingGoalId ? (
            <TouchableOpacity style={styles.secondaryButton} onPress={resetForm}>
              <Text style={styles.secondaryButtonText}>{t("cancel", { defaultValue: "Cancel" })}</Text>
            </TouchableOpacity>
          ) : null}

          {error ? <Text style={styles.errorText}>{error}</Text> : null}
        </View>

        <Text style={styles.sectionTitle}>{t("yourGoals", { defaultValue: "Your goals" })}</Text>

        {goals.length === 0 ? (
          <Text style={styles.emptyText}>
            {t("noGoalsYet", {
              defaultValue: "No savings goals yet. Add your first goal above.",
            })}
          </Text>
        ) : (
          goals.map((goal) => {
            const target = Number(goal.target_amount) || 0;
            const saved = Number(goal.saved_amount) || 0;
            const progressPct = target > 0 ? Math.min(100, (saved / target) * 100) : 0;
            const isCompleted = String(goal.status || "").toLowerCase() === "completed";

            return (
              <View key={goal.id} style={styles.goalCard}>
                <View style={styles.goalTopRow}>
                  <Text style={styles.goalName}>{goal.name}</Text>
                  <View style={[styles.statusPill, isCompleted && styles.statusPillCompleted]}>
                    <Text style={[styles.statusText, isCompleted && styles.statusTextCompleted]}>
                      {isCompleted
                        ? t("completed", { defaultValue: "Completed" })
                        : t("active", { defaultValue: "Active" })}
                    </Text>
                  </View>
                </View>

                <Text style={styles.goalMeta}>
                  {t("goalType", { defaultValue: "Type" })}: {t(`goalType${goal.goal_type}`, { defaultValue: goal.goal_type || "custom" })}
                </Text>
                <Text style={styles.goalMeta}>
                  {t("savedVsTarget", { defaultValue: "Saved vs Target" })}: {formatMoney(saved)} / {formatMoney(target)}
                </Text>
                {goal.target_date ? (
                  <Text style={styles.goalMeta}>
                    {t("targetDate", { defaultValue: "Target date" })}: {String(goal.target_date).slice(0, 10)}
                  </Text>
                ) : null}

                <View style={styles.progressBarWrap}>
                  <View style={[styles.progressBarFill, { width: `${Math.max(3, progressPct)}%` }]} />
                </View>

                <View style={styles.contributionRow}>
                  <TextInput
                    style={styles.contributionInput}
                    keyboardType="decimal-pad"
                    placeholder={t("addSavingsAmount", { defaultValue: "Add savings amount" })}
                    placeholderTextColor={colors.textLight}
                    value={contributionInputs[goal.id] || ""}
                    onChangeText={(value) =>
                      setContributionInputs((prev) => ({
                        ...prev,
                        [goal.id]: value,
                      }))
                    }
                  />
                  <TouchableOpacity
                    style={styles.contributionButton}
                    onPress={() => handleAddContribution(goal)}
                  >
                    <Text style={styles.contributionButtonText}>{t("add", { defaultValue: "Add" })}</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.actionsRow}>
                  <TouchableOpacity style={styles.actionButton} onPress={() => handleEdit(goal)}>
                    <Ionicons name="create-outline" size={14} color={colors.text} />
                    <Text style={styles.actionText}>{t("edit", { defaultValue: "Edit" })}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionButton, styles.deleteActionButton]}
                    onPress={() => handleDelete(goal)}
                  >
                    <Ionicons name="trash-outline" size={14} color={colors.expense} />
                    <Text style={styles.deleteActionText}>{t("delete", { defaultValue: "Delete" })}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}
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
        type="warning"
        title={t("deleteGoalTitle", { defaultValue: "Delete savings goal?" })}
        message={t("deleteGoalMessage", {
          defaultValue: "This goal will be removed permanently.",
        })}
        primaryLabel={t("delete", { defaultValue: "Delete" })}
        secondaryLabel={t("cancel", { defaultValue: "Cancel" })}
        onPrimary={handleConfirmDelete}
        onSecondary={() => {
          setDeleteConfirmVisible(false);
          setPendingDeleteGoal(null);
        }}
      />
    </View>
  );
}
