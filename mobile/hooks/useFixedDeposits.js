import { useCallback, useState } from "react";
import { API_URL } from "../constants/api";

export const useFixedDeposits = (userId) => {
  const [dashboard, setDashboard] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState(null);

  const fetchDashboard = useCallback(async () => {
    if (!userId) return null;

    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(`${API_URL}/fd/dashboard/${userId}`);
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `Failed to fetch FD dashboard: ${response.status} ${errorText}`,
        );
      }

      const data = await response.json();
      setDashboard(data);
      return data;
    } catch (err) {
      setError(err.message || "Failed to fetch fixed deposits");
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  const createDeposit = useCallback(
    async (payload) => {
      if (!userId) throw new Error("Missing user id");

      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch(`${API_URL}/fd`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: userId,
            ...payload,
          }),
        });

        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body?.message || "Failed to create fixed deposit");
        }

        const created = await response.json();
        await fetchDashboard();
        return created;
      } catch (err) {
        setError(err.message || "Failed to create fixed deposit");
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [userId, fetchDashboard],
  );

  const updateDeposit = useCallback(
    async (fdId, payload) => {
      if (!userId) throw new Error("Missing user id");
      if (!fdId) throw new Error("Missing fixed deposit id");

      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch(`${API_URL}/fd/${fdId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: userId,
            ...payload,
          }),
        });

        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body?.message || "Failed to update fixed deposit");
        }

        const updated = await response.json();
        await fetchDashboard();
        return updated;
      } catch (err) {
        setError(err.message || "Failed to update fixed deposit");
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [userId, fetchDashboard],
  );

  const deleteDeposit = useCallback(
    async (fdId) => {
      if (!userId) throw new Error("Missing user id");
      if (!fdId) throw new Error("Missing fixed deposit id");

      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch(
          `${API_URL}/fd/${fdId}?user_id=${encodeURIComponent(userId)}`,
          {
            method: "DELETE",
          },
        );

        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body?.message || "Failed to delete fixed deposit");
        }

        await fetchDashboard();
        return true;
      } catch (err) {
        setError(err.message || "Failed to delete fixed deposit");
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [userId, fetchDashboard],
  );

  const fetchRateComparison = useCallback(
    async (fdId) => {
      if (!userId || !fdId) return null;

      const response = await fetch(
        `${API_URL}/fd/comparison/${userId}/${fdId}`,
      );
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `Failed to fetch FD comparison: ${response.status} ${errorText}`,
        );
      }

      return response.json();
    },
    [userId],
  );

  const fetchRecommendations = useCallback(
    async (fdId) => {
      if (!userId || !fdId) return null;

      const response = await fetch(
        `${API_URL}/fd/recommendations/${userId}/${fdId}`,
      );
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `Failed to fetch FD recommendations: ${response.status} ${errorText}`,
        );
      }

      return response.json();
    },
    [userId],
  );

  return {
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
  };
};
