// react custom hook file

import { useCallback, useState } from "react";
import { Alert, Linking } from "react-native";
import { API_URL } from "../constants/api";

// const API_URL = "https://wallet-api-cxqp.onrender.com/api";
// const API_URL = "http://localhost:5001/api";

export const useTransactions = (userId, userEmail) => {
  const [transactions, setTransactions] = useState([]);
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

  // useCallback is used for performance reasons, it will memoize the function
  const fetchTransactions = useCallback(async () => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout

      const response = await fetch(`${API_URL}/transactions/${userId}`, {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `Failed to fetch transactions: ${response.status} ${errorText}`
        );
      }
      const data = await response.json();
      setTransactions(data);
    } catch (error) {
      if (error.name === "AbortError") {
        console.error(
          "Error fetching transactions: Request timeout - Server may not be running"
        );
      } else if (error.message?.includes("Network request failed")) {
        console.error(
          "Error fetching transactions: Cannot connect to server. Make sure the backend server is running on",
          API_URL
        );
      } else {
        console.error("Error fetching transactions:", error);
      }
    }
  }, [userId]);

  const fetchSummary = useCallback(async () => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout

      const response = await fetch(
        `${API_URL}/transactions/summary/${userId}`,
        {
          signal: controller.signal,
        }
      );
      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `Failed to fetch summary: ${response.status} ${errorText}`
        );
      }
      const data = await response.json();
      setSummary(data);
    } catch (error) {
      if (error.name === "AbortError") {
        console.error(
          "Error fetching summary: Request timeout - Server may not be running"
        );
      } else if (error.message?.includes("Network request failed")) {
        console.error(
          "Error fetching summary: Cannot connect to server. Make sure the backend server is running on",
          API_URL
        );
      } else {
        console.error("Error fetching summary:", error);
      }
    }
  }, [userId]);

  const loadData = useCallback(async () => {
    if (!userId) return;

    setIsLoading(true);
    try {
      // can be run in parallel
      await Promise.all([fetchTransactions(), fetchSummary()]);
    } catch (error) {
      console.error("Error loading data:", error);
    } finally {
      setIsLoading(false);
    }
  }, [fetchTransactions, fetchSummary, userId]);

  const deleteTransaction = async (id) => {
    try {
      const response = await fetch(`${API_URL}/transactions/${id}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("Failed to delete transaction");

      // Refresh data after deletion
      loadData();
    } catch (error) {
      console.error("Error deleting transaction:", error);
      Alert.alert("Error", error.message);
    }
  };

  const exportTransactionsPdf = useCallback(async () => {
    if (!userId) return;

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
      Alert.alert("Error", "Unable to export PDF. Please try again.");
    }
  }, [userId, userEmail]);

  return {
    transactions,
    summary,
    isLoading,
    loadData,
    deleteTransaction,
    exportTransactionsPdf,
  };
};
