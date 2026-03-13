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

export const useTransactions = (userId, userEmail) => {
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
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000); // 15 second timeout

      const response = await fetch(`${API_URL}/transactions/${userId}`, {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `Failed to fetch transactions: ${response.status} ${errorText}`,
        );
      }
      const data = await response.json();
      animateNext();
      setTransactions(data);
    } catch (error) {
      if (error.name === "AbortError") {
        console.error(
          "Error fetching transactions: Request timeout - Server may not be running",
        );
        Alert.alert(
          "Connection Timeout",
          "Unable to connect to the server. Please check:\n\n1. Backend server is running\n2. Correct IP address in mobile/constants/api.js\n3. Both devices are on the same network",
        );
      } else if (error.message?.includes("Network request failed")) {
        console.error(
          "Error fetching transactions: Cannot connect to server. Make sure the backend server is running on",
          API_URL,
        );
        Alert.alert(
          "Connection Failed",
          `Cannot connect to server at ${API_URL}\n\nPlease verify:\n1. Backend server is running\n2. IP address is correct\n3. Firewall is not blocking the connection`,
        );
      } else {
        console.error("Error fetching transactions:", error);
      }
    }
  }, [userId]);

  const fetchSummary = useCallback(async () => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000); // 15 second timeout

      const response = await fetch(
        `${API_URL}/transactions/summary/${userId}`,
        {
          signal: controller.signal,
        },
      );
      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `Failed to fetch summary: ${response.status} ${errorText}`,
        );
      }
      const data = await response.json();
      setSummary(data);
    } catch (error) {
      if (error.name === "AbortError") {
        console.error(
          "Error fetching summary: Request timeout - Server may not be running",
        );
        // Don't show alert for summary timeout to avoid duplicate alerts
      } else if (error.message?.includes("Network request failed")) {
        console.error(
          "Error fetching summary: Cannot connect to server. Make sure the backend server is running on",
          API_URL,
        );
        // Don't show alert for summary network error to avoid duplicate alerts
      } else {
        console.error("Error fetching summary:", error);
      }
    }
  }, [userId]);

  const loadData = useCallback(
    async (options = {}) => {
      if (!userId) return;

      // Only show the full-screen loader on the very first load.
      const showLoader = options.showLoader ?? !hasLoadedOnce;
      if (showLoader) setIsLoading(true);
      try {
        // can be run in parallel
        await Promise.all([fetchTransactions(), fetchSummary()]);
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

      const response = await fetch(`${API_URL}/transactions/user/${userId}`, {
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
  }, [userId, userEmail]);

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
