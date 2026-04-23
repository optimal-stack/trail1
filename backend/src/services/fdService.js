import { sql } from "../config/db.js";

const DEFAULT_COMPOUNDING = 4;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeDateOnly(date) {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return d;
}

export function calculateMaturityDate(startDate, tenureMonths) {
  const start = normalizeDateOnly(startDate);
  if (!start || !Number.isFinite(tenureMonths) || tenureMonths <= 0) {
    return null;
  }

  const maturity = new Date(start);
  maturity.setMonth(maturity.getMonth() + Number(tenureMonths));
  return maturity;
}

export function calculateMaturityAmount({
  principal,
  annualRate,
  tenureMonths,
  compoundingFrequency = DEFAULT_COMPOUNDING,
}) {
  const p = toNumber(principal, NaN);
  const rate = toNumber(annualRate, NaN);
  const n = toNumber(compoundingFrequency, DEFAULT_COMPOUNDING);
  const months = toNumber(tenureMonths, NaN);

  if (
    !Number.isFinite(p) ||
    p <= 0 ||
    !Number.isFinite(rate) ||
    rate < 0 ||
    !Number.isFinite(n) ||
    n <= 0 ||
    !Number.isFinite(months) ||
    months <= 0
  ) {
    return 0;
  }

  const years = months / 12;
  const amount = p * Math.pow(1 + rate / (100 * n), n * years);
  return Number(amount.toFixed(2));
}

function normalizeFdRow(row) {
  const principal = toNumber(row.principal);
  const annualRate = toNumber(row.annual_rate);
  const tenureMonths = toNumber(row.tenure_months);
  const compoundingFrequency = toNumber(
    row.compounding_frequency,
    DEFAULT_COMPOUNDING,
  );

  const startDate = normalizeDateOnly(row.start_date);
  const maturityDate = normalizeDateOnly(
    row.maturity_date || calculateMaturityDate(startDate, tenureMonths),
  );

  const today = normalizeDateOnly(new Date());
  const daysToMaturity =
    maturityDate && today
      ? Math.ceil((maturityDate.getTime() - today.getTime()) / MS_PER_DAY)
      : null;

  const maturityAmount = calculateMaturityAmount({
    principal,
    annualRate,
    tenureMonths,
    compoundingFrequency,
  });

  let maturityStatus = "active";
  if (daysToMaturity !== null && daysToMaturity < 0) {
    maturityStatus = "matured";
  } else if (daysToMaturity !== null && daysToMaturity <= 30) {
    maturityStatus = "upcoming";
  }

  return {
    ...row,
    principal,
    annual_rate: annualRate,
    tenure_months: tenureMonths,
    compounding_frequency: compoundingFrequency,
    maturity_amount: maturityAmount,
    estimated_interest_earned: Number((maturityAmount - principal).toFixed(2)),
    days_to_maturity: daysToMaturity,
    maturity_status: maturityStatus,
  };
}


export async function listFixedDeposits(userId) {
  const rows = await sql`
    SELECT *
    FROM fixed_deposits
    WHERE user_id = ${userId}
    ORDER BY maturity_date ASC, created_at DESC
  `;

  return rows.map((row) => normalizeFdRow(row));
}

export async function getFixedDepositById(userId, fdId) {
  const rows = await sql`
    SELECT *
    FROM fixed_deposits
    WHERE id = ${fdId} AND user_id = ${userId}
    LIMIT 1
  `;

  if (rows.length === 0) return null;
  return normalizeFdRow(rows[0]);
}

export async function createFixedDeposit(userId, payload) {
  const principal = toNumber(payload.principal, NaN);
  const annualRate = toNumber(payload.annual_rate, NaN);
  const tenureMonths = toNumber(payload.tenure_months, NaN);
  const compoundingFrequency = toNumber(
    payload.compounding_frequency,
    DEFAULT_COMPOUNDING,
  );
  const startDate = normalizeDateOnly(payload.start_date);

  if (!startDate || !Number.isFinite(principal) || principal <= 0) {
    throw new Error("Valid start_date and principal are required");
  }

  if (!Number.isFinite(annualRate) || annualRate < 0) {
    throw new Error("Valid annual_rate is required");
  }

  if (!Number.isFinite(tenureMonths) || tenureMonths <= 0) {
    throw new Error("Valid tenure_months is required");
  }

  const maturityDate = calculateMaturityDate(startDate, tenureMonths);
  if (!maturityDate) {
    throw new Error("Could not calculate maturity_date");
  }

  const bankName = String(payload.bank_name || "").trim();
  if (!bankName) {
    throw new Error("bank_name is required");
  }

  const inserted = await sql`
    INSERT INTO fixed_deposits(
      user_id,
      bank_name,
      fd_name,
      principal,
      annual_rate,
      start_date,
      tenure_months,
      compounding_frequency,
      payout_type,
      auto_reinvest,
      status,
      maturity_date,
      notes
    )
    VALUES (
      ${userId},
      ${bankName},
      ${String(payload.fd_name || "").trim() || null},
      ${principal},
      ${annualRate},
      ${startDate.toISOString().slice(0, 10)},
      ${tenureMonths},
      ${compoundingFrequency},
      ${String(payload.payout_type || "cumulative").trim() || "cumulative"},
      ${Boolean(payload.auto_reinvest)},
      ${String(payload.status || "active").trim() || "active"},
      ${maturityDate.toISOString().slice(0, 10)},
      ${String(payload.notes || "").trim() || null}
    )
    RETURNING *
  `;

  return normalizeFdRow(inserted[0]);
}

export async function updateFixedDeposit(userId, fdId, payload) {
  const existing = await getFixedDepositById(userId, fdId);
  if (!existing) return null;

  const merged = {
    ...existing,
    ...payload,
  };

  const principal = toNumber(merged.principal, NaN);
  const annualRate = toNumber(merged.annual_rate, NaN);
  const tenureMonths = toNumber(merged.tenure_months, NaN);
  const compoundingFrequency = toNumber(
    merged.compounding_frequency,
    DEFAULT_COMPOUNDING,
  );
  const startDate = normalizeDateOnly(merged.start_date);
  const maturityDate = calculateMaturityDate(startDate, tenureMonths);

  if (!startDate || !maturityDate) {
    throw new Error("Valid start_date and tenure_months are required");
  }

  if (!Number.isFinite(principal) || principal <= 0) {
    throw new Error("Valid principal is required");
  }

  if (!Number.isFinite(annualRate) || annualRate < 0) {
    throw new Error("Valid annual_rate is required");
  }

  const updated = await sql`
    UPDATE fixed_deposits
    SET
      bank_name = ${String(merged.bank_name || "").trim()},
      fd_name = ${String(merged.fd_name || "").trim() || null},
      principal = ${principal},
      annual_rate = ${annualRate},
      start_date = ${startDate.toISOString().slice(0, 10)},
      tenure_months = ${tenureMonths},
      compounding_frequency = ${compoundingFrequency},
      payout_type = ${String(merged.payout_type || "cumulative").trim() || "cumulative"},
      auto_reinvest = ${Boolean(merged.auto_reinvest)},
      status = ${String(merged.status || "active").trim() || "active"},
      maturity_date = ${maturityDate.toISOString().slice(0, 10)},
      notes = ${String(merged.notes || "").trim() || null},
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ${fdId} AND user_id = ${userId}
    RETURNING *
  `;

  if (updated.length === 0) return null;
  return normalizeFdRow(updated[0]);
}

export async function deleteFixedDeposit(userId, fdId) {
  const removed = await sql`
    DELETE FROM fixed_deposits
    WHERE id = ${fdId} AND user_id = ${userId}
    RETURNING id
  `;

  return removed.length > 0;
}

export async function getFdDashboard(userId) {
  const deposits = await listFixedDeposits(userId);

  const summary = deposits.reduce(
    (acc, fd) => {
      acc.total_principal += fd.principal;
      acc.total_projected_maturity += fd.maturity_amount;

      if (fd.maturity_status === "matured") acc.matured_count += 1;
      if (fd.maturity_status === "upcoming") acc.upcoming_count += 1;
      if (fd.maturity_status === "active") acc.active_count += 1;

      return acc;
    },
    {
      total_count: deposits.length,
      total_principal: 0,
      total_projected_maturity: 0,
      active_count: 0,
      upcoming_count: 0,
      matured_count: 0,
    },
  );

  return {
    summary: {
      ...summary,
      estimated_total_interest: Number(
        (summary.total_projected_maturity - summary.total_principal).toFixed(2),
      ),
      total_principal: Number(summary.total_principal.toFixed(2)),
      total_projected_maturity: Number(
        summary.total_projected_maturity.toFixed(2),
      ),
    },
    upcoming_maturities: deposits
      .filter((fd) => fd.days_to_maturity !== null && fd.days_to_maturity >= 0)
      .sort((a, b) => a.days_to_maturity - b.days_to_maturity)
      .slice(0, 5),
    deposits,
  };
}

export async function listFdRateOffers({ tenureMonths, isActive = true } = {}) {
  const rows = await sql`
    SELECT *
    FROM fd_rate_offers
    WHERE (${tenureMonths || null}::INT IS NULL OR tenure_months = ${tenureMonths || null})
      AND (${isActive}::BOOLEAN = false OR is_active = true)
    ORDER BY tenure_months ASC, annual_rate DESC, effective_from DESC
  `;

  return rows.map((row) => ({
    ...row,
    annual_rate: toNumber(row.annual_rate),
    tenure_months: toNumber(row.tenure_months),
    minimum_amount: toNumber(row.minimum_amount),
  }));
}

export async function createFdRateOffer(payload) {
  const bankName = String(payload.bank_name || "").trim();
  const annualRate = toNumber(payload.annual_rate, NaN);
  const tenureMonths = toNumber(payload.tenure_months, NaN);

  if (!bankName) throw new Error("bank_name is required");
  if (!Number.isFinite(annualRate) || annualRate < 0) {
    throw new Error("Valid annual_rate is required");
  }
  if (!Number.isFinite(tenureMonths) || tenureMonths <= 0) {
    throw new Error("Valid tenure_months is required");
  }

  const rows = await sql`
    INSERT INTO fd_rate_offers(
      bank_name,
      tenure_months,
      annual_rate,
      minimum_amount,
      source,
      effective_from,
      is_active
    )
    VALUES(
      ${bankName},
      ${tenureMonths},
      ${annualRate},
      ${toNumber(payload.minimum_amount, 0)},
      ${String(payload.source || "manual").trim() || "manual"},
      ${String(payload.effective_from || "").trim() || null},
      ${payload.is_active !== undefined ? Boolean(payload.is_active) : true}
    )
    RETURNING *
  `;

  return rows[0];
}


export async function runFdMaturitySweep() {
  const rows = await sql`
    SELECT id, user_id, maturity_date
    FROM fixed_deposits
    WHERE status IN ('active', 'upcoming', 'matured')
  `;

  const today = normalizeDateOnly(new Date());
  const checkpoints = [30, 7, 1, 0];

  let remindersScheduled = 0;

  for (const row of rows) {
    const maturityDate = normalizeDateOnly(row.maturity_date);
    if (!maturityDate || !today) continue;

    const daysLeft = Math.ceil(
      (maturityDate.getTime() - today.getTime()) / MS_PER_DAY,
    );

    let nextStatus = "active";
    if (daysLeft < 0) nextStatus = "matured";
    else if (daysLeft <= 30) nextStatus = "upcoming";

    await sql`
      UPDATE fixed_deposits
      SET status = ${nextStatus}, updated_at = CURRENT_TIMESTAMP
      WHERE id = ${row.id}
    `;

    if (checkpoints.includes(daysLeft)) {
      await sql`
        INSERT INTO fd_maturity_notifications(fd_id, user_id, reminder_date, days_before)
        VALUES (${row.id}, ${row.user_id}, CURRENT_DATE, ${Math.max(daysLeft, 0)})
        ON CONFLICT (fd_id, reminder_date, days_before) DO NOTHING
      `;
      remindersScheduled += 1;
    }
  }

  return {
    processed: rows.length,
    reminders_scheduled: remindersScheduled,
  };
}
