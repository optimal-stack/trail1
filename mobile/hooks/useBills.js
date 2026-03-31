import { useCallback, useMemo, useState } from "react";
import { API_URL } from "../constants/api";

function buildMonthKey(dateValue = new Date()) {
  const date = new Date(dateValue);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export const useBills = (userId) => {
  const [dashboard, setDashboard] = useState({
    month: buildMonthKey(),
    summary: {
      total_bills: 0,
      due_in_month_count: 0,
      overdue_count: 0,
      due_in_next_7_days: 0,
      due_amount_in_month: 0,
    },
    calendar: [],
    upcoming_nudges: [],
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState(null);

  const readErrorMessage = async (response, fallback) => {
    const text = await response.text();
    const raw = String(text || "").toLowerCase();

    if (
      response.status === 404 &&
      (raw.includes("cannot post /api/bills") ||
        raw.includes("cannot get /api/bills") ||
        raw.includes("cannot put /api/bills") ||
        raw.includes("cannot patch /api/bills") ||
        raw.includes("cannot delete /api/bills"))
    ) {
      return "Bills API is missing on the connected backend. Deploy/restart backend with bills routes enabled.";
    }

    if (!text) return fallback;
    try {
      const data = JSON.parse(text);
      return data?.message || fallback;
    } catch {
      return text.slice(0, 180) || fallback;
    }
  };

  const fetchDashboard = useCallback(
    async (month) => {
      if (!userId) return null;

      const monthKey = month || buildMonthKey();
      setIsLoading(true);
      setError(null);
      try {
        const response = await fetch(
          `${API_URL}/bills/dashboard/${userId}?month=${encodeURIComponent(monthKey)}`,
        );

        if (!response.ok) {
          throw new Error(
            await readErrorMessage(response, "Unable to load bill reminders"),
          );
        }

        const data = await response.json();
        setDashboard({
          month: data?.month || monthKey,
          summary: data?.summary || {
            total_bills: 0,
            due_in_month_count: 0,
            overdue_count: 0,
            due_in_next_7_days: 0,
            due_amount_in_month: 0,
          },
          calendar: Array.isArray(data?.calendar) ? data.calendar : [],
          upcoming_nudges: Array.isArray(data?.upcoming_nudges)
            ? data.upcoming_nudges
            : [],
        });

        return data;
      } catch (err) {
        setError(err.message || "Failed to fetch bill dashboard");
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [userId],
  );

  const createBill = useCallback(
    async (payload) => {
      if (!userId) throw new Error("Missing user id");

      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch(`${API_URL}/bills`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: userId,
            ...payload,
          }),
        });

        if (!response.ok) {
          throw new Error(
            await readErrorMessage(response, "Failed to create bill reminder"),
          );
        }

        const created = await response.json();
        await fetchDashboard(
          buildMonthKey(new Date(created?.due_date || Date.now())),
        );
        return created;
      } catch (err) {
        setError(err.message || "Failed to create bill reminder");
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [userId, fetchDashboard],
  );

  const updateBill = useCallback(
    async (billId, payload) => {
      if (!userId) throw new Error("Missing user id");
      if (!billId) throw new Error("Missing bill id");

      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch(`${API_URL}/bills/${billId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: userId,
            ...payload,
          }),
        });

        if (!response.ok) {
          throw new Error(
            await readErrorMessage(response, "Failed to update bill reminder"),
          );
        }

        const updated = await response.json();
        await fetchDashboard(
          buildMonthKey(new Date(updated?.due_date || Date.now())),
        );
        return updated;
      } catch (err) {
        setError(err.message || "Failed to update bill reminder");
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [userId, fetchDashboard],
  );

  const setPaidStatus = useCallback(
    async (billId, isPaid) => {
      if (!userId) throw new Error("Missing user id");
      if (!billId) throw new Error("Missing bill id");

      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch(`${API_URL}/bills/${billId}/pay`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: userId,
            is_paid: isPaid,
          }),
        });

        if (!response.ok) {
          throw new Error(
            await readErrorMessage(response, "Failed to update bill status"),
          );
        }

        const updated = await response.json();
        await fetchDashboard();
        return updated;
      } catch (err) {
        setError(err.message || "Failed to update bill status");
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [userId, fetchDashboard],
  );

  const deleteBill = useCallback(
    async (billId) => {
      if (!userId) throw new Error("Missing user id");
      if (!billId) throw new Error("Missing bill id");

      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch(
          `${API_URL}/bills/${billId}?user_id=${encodeURIComponent(userId)}`,
          { method: "DELETE" },
        );

        if (!response.ok) {
          throw new Error(
            await readErrorMessage(response, "Failed to delete bill reminder"),
          );
        }

        await fetchDashboard();
        return true;
      } catch (err) {
        setError(err.message || "Failed to delete bill reminder");
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [userId, fetchDashboard],
  );

  const monthDate = useMemo(() => {
    const [y, m] = String(dashboard.month || buildMonthKey()).split("-");
    const year = Number(y);
    const monthIndex = Number(m) - 1;
    return new Date(year, monthIndex, 1);
  }, [dashboard.month]);

  return {
    dashboard,
    monthDate,
    isLoading,
    isSaving,
    error,
    fetchDashboard,
    createBill,
    updateBill,
    setPaidStatus,
    deleteBill,
    buildMonthKey,
  };
};
