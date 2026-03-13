import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Dimensions,
} from "react-native";
import { useUser } from "@clerk/clerk-expo";
import { useRouter } from "expo-router";
import { useState, useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import {
  PieChart,
  LineChart,
} from "react-native-chart-kit";
import { useAnalytics } from "../../hooks/useAnalytics";
import { createStyles } from "../../assets/styles/analytics.styles";
import { useTheme } from "../../context/ThemeContext";

// Compute a safe chart width to avoid NaN/negative values used by the chart lib
const windowDims = Dimensions.get("window");
const screenWidth = windowDims && windowDims.width ? windowDims.width : 360;
const chartWidth = Math.max(200, Math.floor(screenWidth - 40));

const PERIODS = [
  { labelKey: "periodWeek", value: "week" },
  { labelKey: "periodMonth", value: "month" },
  { labelKey: "periodYear", value: "year" },
  { labelKey: "periodAll", value: "all" },
];

const CHART_PALETTE = ["#FF8A65", "#4DB6AC", "#FFD54F", "#81C784", "#64B5F6"];

export default function AnalyticsScreen() {
  const { user } = useUser();
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [selectedPeriod, setSelectedPeriod] = useState("month");
  const [refreshing, setRefreshing] = useState(false);
  const { t } = useTranslation();

  const { analytics, isLoading, error, fetchAnalytics } = useAnalytics(user?.id);

  useEffect(() => {
    if (user?.id) {
      fetchAnalytics(selectedPeriod);
    }
  }, [user?.id, selectedPeriod, fetchAnalytics]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchAnalytics(selectedPeriod);
    setRefreshing(false);
  };

  const toNumber = (value) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const formatCurrency = (amount) => `Rs ${Math.abs(toNumber(amount)).toFixed(2)}`;

  const formatPercent = (value) => `${toNumber(value).toFixed(1)}%`;

  const periodLabel = (value) => {
    if (value === "week") return t("periodWeek") || "Week";
    if (value === "month") return t("periodMonth") || "Month";
    if (value === "year") return t("periodYear") || "Year";
    return t("periodAll") || "All";
  };

  const formatTrendLabel = (dateValue) => {
    const date = new Date(dateValue);
    if (selectedPeriod === "year") {
      return date.toLocaleString("en-US", { month: "short" });
    }
    return `${date.getMonth() + 1}/${date.getDate()}`;
  };

  const analyticsView = useMemo(() => {
    if (!analytics) return null;

    const summaryIncome = toNumber(analytics.summary?.total_income);
    const summaryExpenses = toNumber(analytics.summary?.total_expenses);
    const netBalance = summaryIncome - summaryExpenses;
    const rawCategories = analytics.category_breakdown || [];
    const categories = rawCategories
      .map((item) => ({
        category: item.category,
        amount: toNumber(item.total_spent),
        transactionCount: toNumber(item.transaction_count),
      }))
      .filter((item) => item.amount > 0)
      .sort((a, b) => b.amount - a.amount);

    const topCategory = categories[0] || null;
    const top3Spend = categories.slice(0, 3).reduce((sum, item) => sum + item.amount, 0);
    const top3Share = summaryExpenses > 0 ? (top3Spend / summaryExpenses) * 100 : 0;

    const trends = analytics.trends || [];
    const trendLimit = selectedPeriod === "year" ? 12 : selectedPeriod === "week" ? 7 : 8;
    const trendSlice = trends.slice(-trendLimit);
    const trendLabels = trendSlice.map((point) => formatTrendLabel(point.date));
    const incomeData = trendSlice.map((point) => toNumber(point.income));
    const expenseData = trendSlice.map((point) => toNumber(point.expenses));

    const activeDays = trendSlice.filter(
      (point) => toNumber(point.income) > 0 || toNumber(point.expenses) > 0
    ).length;
    const avgDailyExpense = summaryExpenses > 0 ? summaryExpenses / Math.max(activeDays, 1) : 0;
    const savingsRate = summaryIncome > 0 ? (netBalance / summaryIncome) * 100 : 0;
    const burnRate = summaryIncome > 0 ? (summaryExpenses / summaryIncome) * 100 : 0;
    const maxTrendValue = Math.max(0, ...incomeData, ...expenseData);

    const pieData = categories.slice(0, 5).map((item, index) => ({
      name: item.category,
      population: item.amount,
      color: CHART_PALETTE[index % CHART_PALETTE.length],
      legendFontColor: colors.text,
      legendFontSize: 11,
    }));

    const periodSummary =
      selectedPeriod === "week"
        ? "Last 7 days"
        : selectedPeriod === "month"
        ? "Last 30 days"
        : selectedPeriod === "year"
        ? "Last 12 months"
        : "All recorded history";

    const insightText =
      topCategory && summaryExpenses > 0
        ? `${topCategory.category} is your biggest expense bucket at ${formatPercent(
            (topCategory.amount / summaryExpenses) * 100
          )}.`
        : "Add a few expense transactions to unlock personalized insights.";

    const secondaryInsight =
      summaryIncome > 0
        ? `You are spending ${formatPercent(burnRate)} of your income in this period.`
        : "No income recorded in this period, so burn rate is unavailable.";

    return {
      summaryIncome,
      summaryExpenses,
      netBalance,
      categories,
      topCategory,
      top3Share,
      activeDays,
      avgDailyExpense,
      savingsRate,
      burnRate,
      pieData,
      trendLabels,
      incomeData,
      expenseData,
      maxTrendValue,
      periodSummary,
      insightText,
      secondaryInsight,
    };
  }, [analytics, colors.text, selectedPeriod, t]);

  const chartConfig = {
    backgroundColor: colors.card,
    backgroundGradientFrom: colors.card,
    backgroundGradientTo: colors.card,
    decimalPlaces: 0,
    color: (opacity = 1) => colors.text,
    labelColor: (opacity = 1) => colors.text,
    style: {
      borderRadius: 16,
    },
    propsForDots: {
      r: "4",
      strokeWidth: "2",
      stroke: colors.primary,
    },
  };

  const showEmpty =
    !analyticsView ||
    (analyticsView.summaryIncome === 0 && analyticsView.summaryExpenses === 0);

  if (isLoading && !refreshing) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t("analyticsTitle")}</Text>
          <View style={{ width: 24 }} />
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>{t("analyticsTitle")}</Text>
          <Text style={styles.headerSubtitle}>{periodLabel(selectedPeriod)} overview</Text>
        </View>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Period Selector */}
        <View style={styles.periodSelector}>
          {PERIODS.map((period) => (
            <TouchableOpacity
              key={period.value}
              style={[
                styles.periodButton,
                selectedPeriod === period.value && styles.periodButtonActive,
              ]}
              onPress={() => setSelectedPeriod(period.value)}
            >
              <Text
                style={[
                  styles.periodButtonText,
                  selectedPeriod === period.value && styles.periodButtonTextActive,
                ]}
              >
                {t(period.labelKey)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {error ? (
          <View style={styles.errorCard}>
            <Ionicons name="alert-circle" size={20} color={colors.expense} />
            <Text style={styles.errorText}>Unable to load analytics: {error}</Text>
            <TouchableOpacity onPress={onRefresh} style={styles.retryButton}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : showEmpty ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="analytics-outline" size={64} color={colors.textLight} />
            <Text style={styles.emptyText}>{t("noAnalyticsData") || "No analytics data yet"}</Text>
          </View>
        ) : (
          <>
            <View style={styles.pulseCard}>
              <View style={styles.pulseHeader}>
                <Text style={styles.pulseTitle}>Spending Pulse</Text>
                <Text style={styles.pulseSubtitle}>{analyticsView.periodSummary}</Text>
              </View>
              <Text
                style={[
                  styles.pulseBalance,
                  { color: analyticsView.netBalance >= 0 ? colors.income : colors.expense },
                ]}
              >
                {analyticsView.netBalance >= 0 ? "+" : "-"}
                {formatCurrency(analyticsView.netBalance)}
              </Text>
              <Text style={styles.pulseHint}>
                Net balance after expenses for selected period
              </Text>
            </View>

            <View style={styles.metricsGrid}>
              <View style={styles.metricCard}>
                <Text style={styles.metricLabel}>{t("totalIncome")}</Text>
                <Text style={[styles.metricValue, { color: colors.income }]}>
                  {formatCurrency(analyticsView.summaryIncome)}
                </Text>
              </View>
              <View style={styles.metricCard}>
                <Text style={styles.metricLabel}>{t("totalExpenses")}</Text>
                <Text style={[styles.metricValue, { color: colors.expense }]}>
                  {formatCurrency(analyticsView.summaryExpenses)}
                </Text>
              </View>
              <View style={styles.metricCard}>
                <Text style={styles.metricLabel}>Avg daily spend</Text>
                <Text style={styles.metricValue}>{formatCurrency(analyticsView.avgDailyExpense)}</Text>
              </View>
              <View style={styles.metricCard}>
                <Text style={styles.metricLabel}>Savings rate</Text>
                <Text
                  style={[
                    styles.metricValue,
                    { color: analyticsView.savingsRate >= 0 ? colors.income : colors.expense },
                  ]}
                >
                  {formatPercent(analyticsView.savingsRate)}
                </Text>
              </View>
            </View>

            {analyticsView.trendLabels.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>
                  <Ionicons name="trending-up" size={18} color={colors.text} /> {t("spendingTrends") || "Spending trends"}
                </Text>
                <View style={styles.chartContainer}>
                  <LineChart
                    data={{
                      labels: analyticsView.trendLabels,
                      datasets: [
                        {
                          data: analyticsView.incomeData,
                          color: () => colors.income,
                          strokeWidth: 2,
                        },
                        {
                          data: analyticsView.expenseData,
                          color: () => colors.expense,
                          strokeWidth: 2,
                        },
                      ],
                      legend: [t("income") || "Income", t("expense") || "Expense"],
                    }}
                    width={chartWidth}
                    height={220}
                    chartConfig={chartConfig}
                    bezier
                    style={styles.chart}
                    withInnerLines={false}
                    withVerticalLines={false}
                    withShadow={false}
                  />
                </View>
              </View>
            )}

            {analyticsView.pieData.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>
                  <Ionicons name="pie-chart" size={18} color={colors.text} /> {t("spendingByCategory") || "Spending by category"}
                </Text>
                <View style={styles.chartContainer}>
                  <PieChart
                    data={analyticsView.pieData}
                    width={chartWidth}
                    height={220}
                    chartConfig={{
                      ...chartConfig,
                      color: () => "transparent",
                    }}
                    accessor="population"
                    backgroundColor="transparent"
                    paddingLeft="15"
                    hasLegend
                  />
                </View>
              </View>
            )}

            {analyticsView.categories.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>
                  <Ionicons name="pricetag" size={18} color={colors.text} /> {t("categoryBreakdown") || "Category breakdown"}
                </Text>
                <View style={styles.breakdownList}>
                  {analyticsView.categories.map((item, index) => {
                    const categoryShare =
                      analyticsView.summaryExpenses > 0
                        ? (item.amount / analyticsView.summaryExpenses) * 100
                        : 0;
                    return (
                      <View key={index} style={styles.breakdownItem}>
                        <View style={styles.breakdownHeader}>
                          <Text style={styles.breakdownCategory}>#{index + 1} {item.category}</Text>
                          <Text style={styles.breakdownAmount}>
                            {formatCurrency(item.amount)}
                          </Text>
                        </View>
                        <View style={styles.barContainer}>
                          <View
                            style={[
                              styles.bar,
                              {
                                width: `${Math.min(100, Math.max(categoryShare, 2))}%`,
                                backgroundColor: CHART_PALETTE[index % CHART_PALETTE.length],
                              },
                            ]}
                          />
                        </View>
                        <View style={styles.breakdownFooter}>
                          <Text style={styles.breakdownCount}>
                            {item.transactionCount} transactions
                          </Text>
                          <Text style={styles.breakdownPercentage}>{formatPercent(categoryShare)}</Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>
            )}

            <View style={styles.insightCard}>
              <View style={styles.insightHeader}>
                <Ionicons name="bulb-outline" size={18} color={colors.primary} />
                <Text style={styles.insightTitle}>Smart insights</Text>
              </View>
              <Text style={styles.insightText}>{analyticsView.insightText}</Text>
              <Text style={styles.insightText}>{analyticsView.secondaryInsight}</Text>
              <Text style={styles.insightText}>
                Top 3 categories consume {formatPercent(analyticsView.top3Share)} of your total expenses.
              </Text>
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

