import { sql } from "../config/db.js";

function toValidAmount(value, fallback = null) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return parsed;
}

function normalizeStatus(savedAmount, targetAmount) {
  return savedAmount >= targetAmount ? "completed" : "active";
}

function normalizeGoalPayload(payload, options = {}) {
  const { isUpdate = false } = options;

  const name =
    payload?.name !== undefined ? String(payload.name || "").trim() : null;
  const goalType = payload?.goal_type
    ? String(payload.goal_type).trim().toLowerCase()
    : null;
  const targetAmount =
    payload?.target_amount !== undefined
      ? toValidAmount(payload.target_amount)
      : null;
  const savedAmount =
    payload?.saved_amount !== undefined
      ? toValidAmount(payload.saved_amount)
      : null;
  const targetDate = payload?.target_date
    ? String(payload.target_date).slice(0, 10)
    : null;
  const notes = payload?.notes ? String(payload.notes).trim() : null;

  if (!isUpdate) {
    if (!name) {
      return { ok: false, message: "Goal name is required" };
    }

    if (!Number.isFinite(targetAmount) || targetAmount <= 0) {
      return { ok: false, message: "target_amount must be a positive number" };
    }

    if (
      savedAmount !== null &&
      (!Number.isFinite(savedAmount) || savedAmount < 0)
    ) {
      return { ok: false, message: "saved_amount must be zero or more" };
    }
  }

  if (isUpdate && name !== null && !name) {
    return { ok: false, message: "Goal name cannot be empty" };
  }

  if (
    targetAmount !== null &&
    (!Number.isFinite(targetAmount) || targetAmount <= 0)
  ) {
    return { ok: false, message: "target_amount must be a positive number" };
  }

  if (
    savedAmount !== null &&
    (!Number.isFinite(savedAmount) || savedAmount < 0)
  ) {
    return { ok: false, message: "saved_amount must be zero or more" };
  }

  return {
    ok: true,
    value: {
      name,
      goal_type: goalType,
      target_amount: targetAmount,
      saved_amount: savedAmount,
      target_date: targetDate,
      notes,
    },
  };
}

async function buildGoalsDashboard(userId) {
  const goals = await sql`
    SELECT *
    FROM goals
    WHERE user_id = ${userId}
    ORDER BY updated_at DESC, id DESC
  `;

  const summaryResult = await sql`
    SELECT
      COALESCE(SUM(target_amount), 0) AS total_target,
      COALESCE(SUM(saved_amount), 0) AS total_saved,
      COALESCE(SUM(target_amount - saved_amount), 0) AS remaining,
      COUNT(*) FILTER (WHERE status = 'active') AS active_count,
      COUNT(*) FILTER (WHERE status = 'completed') AS completed_count
    FROM goals
    WHERE user_id = ${userId}
  `;

  return {
    summary: summaryResult[0] || {
      total_target: 0,
      total_saved: 0,
      remaining: 0,
      active_count: 0,
      completed_count: 0,
    },
    goals,
  };
}

export async function getGoalsByUserId(req, res) {
  try {
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({ message: "userId is required" });
    }

    const dashboard = await buildGoalsDashboard(userId);
    return res.status(200).json(dashboard);
  } catch (error) {
    console.log("Error getting goals", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function createGoal(req, res) {
  try {
    const userId = String(req.body?.user_id || "").trim();

    if (!userId) {
      return res.status(400).json({ message: "user_id is required" });
    }

    const normalized = normalizeGoalPayload(req.body);
    if (!normalized.ok) {
      return res.status(400).json({ message: normalized.message });
    }

    const payload = normalized.value;
    const safeSaved = payload.saved_amount === null ? 0 : payload.saved_amount;
    const status = normalizeStatus(safeSaved, payload.target_amount);

    const created = await sql`
      INSERT INTO goals(
        user_id,
        name,
        goal_type,
        target_amount,
        saved_amount,
        target_date,
        notes,
        status,
        updated_at
      )
      VALUES (
        ${userId},
        ${payload.name},
        ${payload.goal_type || "custom"},
        ${payload.target_amount},
        ${safeSaved},
        ${payload.target_date},
        ${payload.notes},
        ${status},
        CURRENT_TIMESTAMP
      )
      RETURNING *
    `;

    return res.status(201).json(created[0]);
  } catch (error) {
    console.log("Error creating goal", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function updateGoal(req, res) {
  try {
    const { goalId } = req.params;
    const userId = String(req.body?.user_id || "").trim();

    if (!goalId) {
      return res.status(400).json({ message: "goalId is required" });
    }

    if (!userId) {
      return res.status(400).json({ message: "user_id is required" });
    }

    const existingRows = await sql`
      SELECT *
      FROM goals
      WHERE id = ${goalId} AND user_id = ${userId}
      LIMIT 1
    `;

    if (existingRows.length === 0) {
      return res.status(404).json({ message: "Goal not found" });
    }

    const normalized = normalizeGoalPayload(req.body, { isUpdate: true });
    if (!normalized.ok) {
      return res.status(400).json({ message: normalized.message });
    }

    const existing = existingRows[0];
    const payload = normalized.value;

    const nextTarget =
      payload.target_amount === null
        ? Number(existing.target_amount)
        : payload.target_amount;
    const nextSaved =
      payload.saved_amount === null
        ? Number(existing.saved_amount)
        : payload.saved_amount;

    if (nextSaved < 0 || nextTarget <= 0) {
      return res.status(400).json({ message: "Invalid amounts" });
    }

    const updated = await sql`
      UPDATE goals
      SET
        name = ${payload.name ?? existing.name},
        goal_type = ${payload.goal_type ?? existing.goal_type},
        target_amount = ${nextTarget},
        saved_amount = ${nextSaved},
        target_date = ${payload.target_date ?? existing.target_date},
        notes = ${payload.notes ?? existing.notes},
        status = ${normalizeStatus(nextSaved, nextTarget)},
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ${goalId} AND user_id = ${userId}
      RETURNING *
    `;

    return res.status(200).json(updated[0]);
  } catch (error) {
    console.log("Error updating goal", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function addGoalContribution(req, res) {
  try {
    const { goalId } = req.params;
    const userId = String(req.body?.user_id || "").trim();
    const amount = toValidAmount(req.body?.amount);

    if (!goalId) {
      return res.status(400).json({ message: "goalId is required" });
    }

    if (!userId) {
      return res.status(400).json({ message: "user_id is required" });
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      return res
        .status(400)
        .json({ message: "amount must be a positive number" });
    }

    const existingRows = await sql`
      SELECT *
      FROM goals
      WHERE id = ${goalId} AND user_id = ${userId}
      LIMIT 1
    `;

    if (existingRows.length === 0) {
      return res.status(404).json({ message: "Goal not found" });
    }

    const existing = existingRows[0];
    const nextSaved = Number(existing.saved_amount) + amount;
    const target = Number(existing.target_amount);

    const updated = await sql`
      UPDATE goals
      SET
        saved_amount = ${nextSaved},
        status = ${normalizeStatus(nextSaved, target)},
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ${goalId} AND user_id = ${userId}
      RETURNING *
    `;

    return res.status(200).json(updated[0]);
  } catch (error) {
    console.log("Error adding goal contribution", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function deleteGoal(req, res) {
  try {
    const { goalId } = req.params;
    const userId = String(req.query?.user_id || "").trim();

    if (!goalId) {
      return res.status(400).json({ message: "goalId is required" });
    }

    if (!userId) {
      return res
        .status(400)
        .json({ message: "user_id query param is required" });
    }

    const deleted = await sql`
      DELETE FROM goals
      WHERE id = ${goalId} AND user_id = ${userId}
      RETURNING id
    `;

    if (deleted.length === 0) {
      return res.status(404).json({ message: "Goal not found" });
    }

    return res.status(200).json({ success: true });
  } catch (error) {
    console.log("Error deleting goal", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}
