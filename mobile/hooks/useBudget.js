import { useCallback, useState } from "react";
import { Alert } from "react-native";
import { API_URL } from "../constants/api";

export const useBudget = (userId) => {
  const [budget, setBudget] = useState({ monthly_budget: 0, updated_at: null });
  const [isLoading, setIsLoading] = useState(false);

  const fetchBudget = useCallback(async () => {
    if (!userId) return;

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      const response = await fetch(`${API_URL}/budget/${userId}`, {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`Failed to fetch budget: ${response.status}`);
      }
      const data = await response.json();
      setBudget(data);
    } catch (error) {
      if (error.name !== "AbortError") {
        console.error("Error fetching budget:", error);
      }
    }
  }, [userId]);

  const setMonthlyBudget = useCallback(
    async (amount) => {
      if (!userId) {
        Alert.alert("Error", "User ID is missing");
        return { success: false, error: "User ID is missing" };
      }

      setIsLoading(true);
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);

        const url = `${API_URL}/budget/${userId}`;
        console.log("Setting budget - URL:", url, "Amount:", amount);

        const response = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ monthly_budget: amount }),
          signal: controller.signal,
        });
        clearTimeout(timeoutId);

        if (!response.ok) {
          // Check if response is JSON before trying to parse
          const contentType = response.headers.get("content-type");
          let errorMessage = "Failed to set budget";

          if (contentType && contentType.includes("application/json")) {
            try {
              const errorData = await response.json();
              errorMessage = errorData.message || errorMessage;
            } catch (parseError) {
              errorMessage = `Server error: ${response.status}`;
            }
          } else {
            // Response is not JSON (might be HTML error page)
            const text = await response.text();
            console.error("Non-JSON error response:", text.substring(0, 200));
            errorMessage = `Server error: ${response.status}. Please check if the server is running correctly.`;
          }

          throw new Error(errorMessage);
        }

        // Check if response is JSON before parsing
        const contentType = response.headers.get("content-type");
        if (!contentType || !contentType.includes("application/json")) {
          throw new Error("Server returned invalid response format");
        }

        const data = await response.json();
        setBudget(data);
        return { success: true };
      } catch (error) {
        console.error("Error setting budget:", error);
        const errorMessage =
          error.message ||
          "Failed to set budget. Please check your connection and try again.";
        Alert.alert("Error", errorMessage);
        return { success: false, error: errorMessage };
      } finally {
        setIsLoading(false);
      }
    },
    [userId]
  );

  return {
    budget,
    isLoading,
    fetchBudget,
    setMonthlyBudget,
  };
};
