import { sql } from "../config/db.js";

const VALID_RECURRENCE = new Set(["none", "weekly", "monthly", "yearly"]);

function toValidAmount(value, fallback = null) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return parsed;
}

function toSafeDate(value) {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  const day = String(parsed.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function normalizeNudgeDays(rawNudges) {
  if (!Array.isArray(rawNudges)) return [7, 3, 1, 0];

  const cleaned = rawNudges
    .map((value) => Number(value))
    .filter((value) => Number.isInteger(value) && value >= 0 && value <= 30);

  if (cleaned.length === 0) return [7, 3, 1, 0];

  return [...new Set(cleaned)].sort((a, b) => b - a);
}

function normalizeBillPayload(payload, options = {}) {
  const { isUpdate = false } = options;

  const title =
    payload?.title !== undefined ? String(payload.title || "").trim() : null;
  const amount =
    payload?.amount !== undefined ? toValidAmount(payload.amount) : null;
  const category =
    payload?.category !== undefined
      ? String(payload.category || "")
          .trim()
          .toLowerCase()
      : null;
  const dueDate =
    payload?.due_date !== undefined ? toSafeDate(payload.due_date) : null;
  const recurrence =
    payload?.recurrence !== undefined
      ? String(payload.recurrence || "")
          .trim()
          .toLowerCase()
      : null;
  const notes =
    payload?.notes !== undefined ? String(payload.notes || "").trim() : null;
  const nudgeDays =
    payload?.nudge_days !== undefined
      ? normalizeNudgeDays(payload.nudge_days)
      : null;
  const isPaid =
    payload?.is_paid !== undefined ? Boolean(payload.is_paid) : null;

  if (!isUpdate) {
    if (!title) {
      return { ok: false, message: "Bill title is required" };
    }
    if (!dueDate) {
      return {
        ok: false,
        message: "due_date is required in YYYY-MM-DD format",
      };
    }
  }

  if (isUpdate && title !== null && !title) {
    return { ok: false, message: "Bill title cannot be empty" };
  }

  if (amount !== null && (!Number.isFinite(amount) || amount < 0)) {
    return { ok: false, message: "amount must be zero or more" };
  }

  if (dueDate === null && payload?.due_date !== undefined) {
    return {
      ok: false,
      message: "due_date must be a valid date in YYYY-MM-DD format",
    };
  }

  if (recurrence !== null && !VALID_RECURRENCE.has(recurrence)) {
    return {
      ok: false,
      message: "recurrence must be one of: none, weekly, monthly, yearly",
    };
  }

  return {
    ok: true,
    value: {
      title,
      amount,
      category,
      due_date: dueDate,
      recurrence,
      notes,
      nudge_days: nudgeDays,
      is_paid: isPaid,
    },
  };
}

function getMonthRange(monthInput) {
  const now = new Date();
  const safeMonth = /^\d{4}-\d{2}$/.test(String(monthInput || ""))
    ? String(monthInput)
    : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const [yearRaw, monthRaw] = safeMonth.split("-");
  const year = Number(yearRaw);
  const monthIndex = Number(monthRaw) - 1;

  const start = new Date(year, monthIndex, 1);
  const end = new Date(year, monthIndex + 1, 0);

  const toIso = (dateObj) => {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  };

  return {
    month: safeMonth,
    startDate: toIso(start),
    endDate: toIso(end),
  };
}

export async function getBillsByUserId(req, res) {
  try {
    const { userId } = req.params;
    if (!userId) {
      return res.status(400).json({ message: "userId is required" });
    }

    const bills = await sql`
      SELECT *
      FROM bills
      WHERE user_id = ${userId}
      ORDER BY due_date ASC, id ASC
    `;

    return res.status(200).json(bills);
  } catch (error) {
    console.log("Error getting bills", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function getBillsDashboard(req, res) {
  try {
    const { userId } = req.params;
    const { month } = req.query;

    if (!userId) {
      return res.status(400).json({ message: "userId is required" });
    }

    const { month: normalizedMonth, startDate, endDate } = getMonthRange(month);

    const [calendarBills, upcoming, totals] = await Promise.all([
      sql`
        SELECT
          id,
          user_id,
          title,
          amount,
          category,
          due_date,
          recurrence,
          nudge_days,
          is_paid,
          notes,
          created_at,
          updated_at,
          (due_date - CURRENT_DATE) AS days_until_due
        FROM bills
        WHERE user_id = ${userId}
          AND due_date BETWEEN ${startDate}::date AND ${endDate}::date
        ORDER BY due_date ASC, is_paid ASC, id ASC
      `,
      sql`
        SELECT
          id,
          title,
          amount,
          category,
          due_date,
          recurrence,
          nudge_days,
          (due_date - CURRENT_DATE) AS days_until_due
        FROM bills
        WHERE user_id = ${userId}
          AND is_paid = false
          AND due_date BETWEEN CURRENT_DATE AND (CURRENT_DATE + INTERVAL '14 days')
        ORDER BY due_date ASC, id ASC
        LIMIT 12
      `,
      sql`
        SELECT
          COUNT(*) AS total_bills,
          COUNT(*) FILTER (
            WHERE is_paid = false
              AND due_date BETWEEN ${startDate}::date AND ${endDate}::date
          ) AS due_in_month_count,
          COUNT(*) FILTER (
            WHERE is_paid = false
              AND due_date < CURRENT_DATE
          ) AS overdue_count,
          COUNT(*) FILTER (
            WHERE is_paid = false
              AND due_date BETWEEN CURRENT_DATE AND (CURRENT_DATE + INTERVAL '7 days')
          ) AS due_in_next_7_days,
          COALESCE(SUM(amount) FILTER (
            WHERE is_paid = false
              AND due_date BETWEEN ${startDate}::date AND ${endDate}::date
          ), 0) AS due_amount_in_month
        FROM bills
        WHERE user_id = ${userId}
      `,
    ]);

    return res.status(200).json({
      month: normalizedMonth,
      summary: totals[0] || {
        total_bills: 0,
        due_in_month_count: 0,
        overdue_count: 0,
        due_in_next_7_days: 0,
        due_amount_in_month: 0,
      },
      calendar: Array.isArray(calendarBills) ? calendarBills : [],
      upcoming_nudges: Array.isArray(upcoming) ? upcoming : [],
    });
  } catch (error) {
    console.log("Error getting bill dashboard", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function createBill(req, res) {
  try {
    const userId = String(req.body?.user_id || "").trim();
    if (!userId) {
      return res.status(400).json({ message: "user_id is required" });
    }

    const normalized = normalizeBillPayload(req.body);
    if (!normalized.ok) {
      return res.status(400).json({ message: normalized.message });
    }

    const payload = normalized.value;
    const created = await sql`
      INSERT INTO bills(
        user_id,
        title,
        amount,
        category,
        due_date,
        recurrence,
        nudge_days,
        is_paid,
        notes,
        updated_at
      )
      VALUES (
        ${userId},
        ${payload.title},
        ${payload.amount ?? 0},
        ${payload.category || "general"},
        ${payload.due_date},
        ${payload.recurrence || "monthly"},
        ${payload.nudge_days || [7, 3, 1, 0]},
        ${payload.is_paid ?? false},
        ${payload.notes || null},
        CURRENT_TIMESTAMP
      )
      RETURNING *
    `;

    return res.status(201).json(created[0]);
  } catch (error) {
    console.log("Error creating bill", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function updateBill(req, res) {
  try {
    const { billId } = req.params;
    const userId = String(req.body?.user_id || "").trim();

    if (!billId) {
      return res.status(400).json({ message: "billId is required" });
    }

    if (!userId) {
      return res.status(400).json({ message: "user_id is required" });
    }

    const existingRows = await sql`
      SELECT *
      FROM bills
      WHERE id = ${billId} AND user_id = ${userId}
      LIMIT 1
    `;

    if (existingRows.length === 0) {
      return res.status(404).json({ message: "Bill not found" });
    }

    const normalized = normalizeBillPayload(req.body, { isUpdate: true });
    if (!normalized.ok) {
      return res.status(400).json({ message: normalized.message });
    }

    const existing = existingRows[0];
    const payload = normalized.value;

    const updated = await sql`
      UPDATE bills
      SET
        title = ${payload.title ?? existing.title},
        amount = ${payload.amount ?? Number(existing.amount) ?? 0},
        category = ${payload.category ?? existing.category},
        due_date = ${payload.due_date ?? existing.due_date},
        recurrence = ${payload.recurrence ?? existing.recurrence},
        nudge_days = ${payload.nudge_days ?? existing.nudge_days},
        is_paid = ${payload.is_paid ?? existing.is_paid},
        notes = ${payload.notes ?? existing.notes},
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ${billId} AND user_id = ${userId}
      RETURNING *
    `;

    return res.status(200).json(updated[0]);
  } catch (error) {
    console.log("Error updating bill", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function setBillPaidStatus(req, res) {
  try {
    const { billId } = req.params;
    const userId = String(req.body?.user_id || "").trim();
    const isPaid = Boolean(req.body?.is_paid);

    if (!billId) {
      return res.status(400).json({ message: "billId is required" });
    }

    if (!userId) {
      return res.status(400).json({ message: "user_id is required" });
    }

    const updated = await sql`
      UPDATE bills
      SET
        is_paid = ${isPaid},
        last_paid_at = CASE WHEN ${isPaid} THEN CURRENT_TIMESTAMP ELSE NULL END,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ${billId} AND user_id = ${userId}
      RETURNING *
    `;

    if (updated.length === 0) {
      return res.status(404).json({ message: "Bill not found" });
    }

    return res.status(200).json(updated[0]);
  } catch (error) {
    console.log("Error updating bill paid status", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function deleteBill(req, res) {
  try {
    const { billId } = req.params;
    const userId = String(req.query?.user_id || "").trim();

    if (!billId) {
      return res.status(400).json({ message: "billId is required" });
    }

    if (!userId) {
      return res
        .status(400)
        .json({ message: "user_id query param is required" });
    }

    const removed = await sql`
      DELETE FROM bills
      WHERE id = ${billId} AND user_id = ${userId}
      RETURNING id
    `;

    if (removed.length === 0) {
      return res.status(404).json({ message: "Bill not found" });
    }

    return res.status(200).json({ message: "Bill deleted" });
  } catch (error) {
    console.log("Error deleting bill", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}
