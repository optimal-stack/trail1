// react custom hook file

import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Linking,
  LayoutAnimation,
  Platform,
  UIManager,
} from "react-native";
import { API_URL } from "../constants/api";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const fetchJsonWithTimeoutAndRetry = async (
  url,
  { timeoutMs = 30000, retries = 1, retryDelayMs = 1200 } = {},
) => {
  let lastError;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `Request failed: ${response.status} ${errorText || response.statusText}`,
        );
      }

      return await response.json();
    } catch (error) {
      clearTimeout(timeoutId);
      lastError = error;

      if (attempt === retries) {
        throw error;
      }

      await sleep(retryDelayMs * (attempt + 1));
    }
  }

  throw lastError;
};

export const useTransactions = (userId, userEmail, walletId = null) => {
  const RECENT_TRANSACTIONS_LIMIT = 150;
  const [transactions, setTransactions] = useState([]);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [summary, setSummary] = useState({
    balance: 0,
    income: 0,
    expenses: 0,
    monthly_budget: 0,
    monthly_spending: 0,
    is_over_budget: false,
    remaining_budget: 0,
  });
  const [isLoading, setIsLoading] = useState(true);

  // Enable LayoutAnimation only on older Android architecture.
  useEffect(() => {
    const isOldArchitecture = !global.nativeFabricUIManager;
    if (
      Platform.OS === "android" &&
      isOldArchitecture &&
      UIManager.setLayoutAnimationEnabledExperimental
    ) {
      UIManager.setLayoutAnimationEnabledExperimental(true);
    }
  }, []);

  const animateNext = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
  };

  // useCallback is used for performance reasons, it will memoize the function
  const fetchTransactions = useCallback(async () => {
    try {
      const txUrl = walletId
        ? `${API_URL}/transactions/${userId}?wallet_id=${encodeURIComponent(walletId)}&limit=${RECENT_TRANSACTIONS_LIMIT}`
        : `${API_URL}/transactions/${userId}?limit=${RECENT_TRANSACTIONS_LIMIT}`;
      const data = await fetchJsonWithTimeoutAndRetry(txUrl, {
        // Keep first screen responsive: fail fast on cold starts.
        timeoutMs: hasLoadedOnce ? 12000 : 6500,
        retries: hasLoadedOnce ? 1 : 0,
        retryDelayMs: 800,
      });
      animateNext();
      setTransactions(data);
    } catch (error) {
      if (error.name === "AbortError") {
        // On first app open, backend cold starts are common; fail silently.
        if (hasLoadedOnce) {
          Alert.alert(
            "Connection Timeout",
            "Server took too long to respond. Please try again in a few seconds.",
          );
        }
      } else if (error.message?.includes("Network request failed")) {
        if (hasLoadedOnce) {
          Alert.alert(
            "Connection Failed",
            `Cannot connect to server at ${API_URL}\n\nPlease verify:\n1. Backend server is running\n2. URL is correct\n3. Network connection is stable`,
          );
        }
      } else {
        console.error("Error fetching transactions:", error);
      }
    }
  }, [userId, hasLoadedOnce, walletId]);

  const fetchSummary = useCallback(async () => {
    try {
      const summaryUrl = walletId
        ? `${API_URL}/transactions/summary/${userId}?wallet_id=${encodeURIComponent(walletId)}`
        : `${API_URL}/transactions/summary/${userId}`;
      const data = await fetchJsonWithTimeoutAndRetry(summaryUrl, {
        // Summary should not block startup; keep timeout short.
        timeoutMs: hasLoadedOnce ? 10000 : 5500,
        retries: hasLoadedOnce ? 1 : 0,
        retryDelayMs: 800,
      });
      setSummary(data);
    } catch (error) {
      if (error.name === "AbortError") {
        // Keep summary timeout silent to avoid noisy startup errors.
      } else if (error.message?.includes("Network request failed")) {
        // Keep summary network errors silent to avoid duplicate alerts.
      } else {
        console.error("Error fetching summary:", error);
      }
    }
  }, [userId, hasLoadedOnce, walletId]);

  const loadData = useCallback(
    async (options = {}) => {
      if (!userId) return;

      // Only show the full-screen loader on the very first load.
      const showLoader = options.showLoader ?? !hasLoadedOnce;
      if (showLoader) setIsLoading(true);
      try {
        // Run in parallel but avoid extending startup due to one slow endpoint.
        await Promise.allSettled([fetchTransactions(), fetchSummary()]);
      } catch (error) {
        console.error("Error loading data:", error);
      } finally {
        setHasLoadedOnce(true);
        if (showLoader) setIsLoading(false);
      }
    },
    [fetchTransactions, fetchSummary, userId, hasLoadedOnce],
  );

  const deleteTransaction = async (id) => {
    try {
      // Optimistic UI update + animation
      animateNext();
      setTransactions((prev) => prev.filter((t) => t.id !== id));

      const response = await fetch(`${API_URL}/transactions/${id}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("Failed to delete transaction");

      // Refresh data after deletion
      loadData({ showLoader: false });
    } catch (error) {
      console.error("Error deleting transaction:", error);
      Alert.alert("Error", error.message);
      loadData({ showLoader: false });
    }
  };

  const deleteAllTransactions = async () => {
    try {
      animateNext();
      setTransactions([]);

      const deleteAllUrl = walletId
        ? `${API_URL}/transactions/user/${userId}?wallet_id=${encodeURIComponent(walletId)}`
        : `${API_URL}/transactions/user/${userId}`;

      const response = await fetch(deleteAllUrl, {
        method: "DELETE",
      });
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `Failed to delete all transactions: ${response.status} ${errorText}`,
        );
      }

      loadData({ showLoader: false });
    } catch (error) {
      console.error("Error deleting all transactions:", error);
      Alert.alert(
        "Error",
        error.message || "Failed to delete all transactions",
      );
      loadData({ showLoader: false });
    }
  };

  const exportTransactionsPdf = useCallback(async () => {
    if (!userId) {
      Alert.alert("Error", "User ID is missing. Cannot export PDF.");
      return;
    }

    const baseUrl = `${API_URL}/transactions/${userId}/export/pdf`;
    const query = [];
    if (walletId) {
      query.push(`wallet_id=${encodeURIComponent(walletId)}`);
    }
    if (userEmail) {
      query.push(`email=${encodeURIComponent(userEmail)}`);
    }
    const url = query.length ? `${baseUrl}?${query.join("&")}` : baseUrl;

    try {
      const canOpen = await Linking.canOpenURL(url);
      if (!canOpen) {
        throw new Error("Unable to open export link");
      }
      await Linking.openURL(url);
    } catch (error) {
      console.error("Error exporting transactions PDF:", error);
      if (
        error.message?.includes("Network request failed") ||
        error.message?.includes("timeout")
      ) {
        Alert.alert(
          "Export Failed",
          "Unable to connect to server for PDF export.\n\nPlease check:\n1. Backend server is running\n2. Network connection is stable\n3. Try again later",
        );
      } else {
        Alert.alert("Error", "Unable to export PDF. Please try again.");
      }
    }
  }, [userId, userEmail, walletId]);

  return {
    transactions,
    summary,
    isLoading,
    loadData,
    deleteTransaction,
    exportTransactionsPdf,
    deleteAllTransactions,
  };
};
