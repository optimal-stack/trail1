import { useCallback, useState } from "react";
import { API_URL } from "../constants/api";

export const useGoals = (userId) => {
  const [dashboard, setDashboard] = useState({
    summary: {
      total_target: 0,
      total_saved: 0,
      remaining: 0,
      active_count: 0,
      completed_count: 0,
    },
    goals: [],
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState(null);

  const readErrorMessage = async (response, fallback) => {
    const text = await response.text();
    const raw = String(text || "").toLowerCase();

    if (
      response.status === 404 &&
      (raw.includes("cannot post /api/goals") ||
        raw.includes("cannot get /api/goals") ||
        raw.includes("cannot put /api/goals") ||
        raw.includes("cannot patch /api/goals") ||
        raw.includes("cannot delete /api/goals"))
    ) {
      return "Goals API is missing on the connected backend. Deploy/restart backend with goals routes enabled.";
    }

    if (!text) return fallback;
    try {
      const data = JSON.parse(text);
      return data?.message || fallback;
    } catch {
      return text.slice(0, 160) || fallback;
    }
  };

  const fetchGoals = useCallback(async () => {
    if (!userId) return null;

    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(`${API_URL}/goals/${userId}`);
      if (!response.ok) {
        const text = await response.text();
        const raw = String(text || "").toLowerCase();

        if (response.status === 404 && raw.includes("cannot get /api/goals")) {
          throw new Error(
            "Goals API is not available on this server yet. Restart/redeploy backend and try again.",
          );
        }

        throw new Error(
          `Unable to load goals (HTTP ${response.status}). ${text?.slice(0, 140) || ""}`.trim(),
        );
      }

      const data = await response.json();
      setDashboard({
        summary: data?.summary || {
          total_target: 0,
          total_saved: 0,
          remaining: 0,
          active_count: 0,
          completed_count: 0,
        },
        goals: Array.isArray(data?.goals) ? data.goals : [],
      });
      return data;
    } catch (err) {
      if (
        String(err?.message || "")
          .toLowerCase()
          .includes("network request failed")
      ) {
        setError(
          "Unable to reach server. Check internet connection or API URL, then retry.",
        );
      } else {
        setError(err.message || "Failed to fetch goals");
      }
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  const createGoal = useCallback(
    async (payload) => {
      if (!userId) throw new Error("Missing user id");

      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch(`${API_URL}/goals`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: userId,
            ...payload,
          }),
        });

        if (!response.ok) {
          throw new Error(
            await readErrorMessage(response, "Failed to create goal"),
          );
        }

        const created = await response.json();
        await fetchGoals();
        return created;
      } catch (err) {
        setError(err.message || "Failed to create goal");
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [userId, fetchGoals],
  );

  const updateGoal = useCallback(
    async (goalId, payload) => {
      if (!userId) throw new Error("Missing user id");
      if (!goalId) throw new Error("Missing goal id");

      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch(`${API_URL}/goals/${goalId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: userId,
            ...payload,
          }),
        });

        if (!response.ok) {
          throw new Error(
            await readErrorMessage(response, "Failed to update goal"),
          );
        }

        const updated = await response.json();
        await fetchGoals();
        return updated;
      } catch (err) {
        setError(err.message || "Failed to update goal");
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [userId, fetchGoals],
  );

  const addContribution = useCallback(
    async (goalId, amount) => {
      if (!userId) throw new Error("Missing user id");
      if (!goalId) throw new Error("Missing goal id");

      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch(`${API_URL}/goals/${goalId}/contribute`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: userId,
            amount,
          }),
        });

        if (!response.ok) {
          throw new Error(
            await readErrorMessage(response, "Failed to add contribution"),
          );
        }

        const updated = await response.json();
        await fetchGoals();
        return updated;
      } catch (err) {
        setError(err.message || "Failed to add contribution");
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [userId, fetchGoals],
  );

  const deleteGoal = useCallback(
    async (goalId) => {
      if (!userId) throw new Error("Missing user id");
      if (!goalId) throw new Error("Missing goal id");

      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch(
          `${API_URL}/goals/${goalId}?user_id=${encodeURIComponent(userId)}`,
          {
            method: "DELETE",
          },
        );

        if (!response.ok) {
          throw new Error(
            await readErrorMessage(response, "Failed to delete goal"),
          );
        }

        await fetchGoals();
        return true;
      } catch (err) {
        setError(err.message || "Failed to delete goal");
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [userId, fetchGoals],
  );

  return {
    dashboard,
    isLoading,
    isSaving,
    error,
    fetchGoals,
    createGoal,
    updateGoal,
    addContribution,
    deleteGoal,
  };
};
