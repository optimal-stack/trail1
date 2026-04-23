import PDFDocument from "pdfkit";
import crypto from "crypto";
import { sql } from "../config/db.js";
import {
  ensurePersonalWallet,
  getWalletIfMember,
} from "../services/walletService.js";

const ALLOWED_SOURCES = new Set([
  "manual",
  "bulk",
  "csv",
  "sms",
  "ocr",
  "recurring",
  "api",
]);

function parseOptionalDate(rawDate) {
  if (!rawDate) return null;
  const parsed = new Date(rawDate);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function normalizeSource(rawSource, fallback = "manual") {
  const source = String(rawSource || fallback)
    .trim()
    .toLowerCase();
  return ALLOWED_SOURCES.has(source) ? source : fallback;
}

function normalizeTransactionPayload(payload, options = {}) {
  const {
    requireUserId = false,
    fallbackUserId = null,
    fallbackSource = "manual",
  } = options;

  const title = String(payload?.title || "").trim();
  const category = String(payload?.category || "").trim();
  const festival = payload?.festival ? String(payload.festival).trim() : null;
  const merchant = payload?.merchant ? String(payload.merchant).trim() : null;
  const notes = payload?.notes ? String(payload.notes).trim() : null;
  const externalRef = payload?.external_ref
    ? String(payload.external_ref).trim()
    : null;
  const occurredAt = parseOptionalDate(payload?.occurred_at);
  const source = normalizeSource(payload?.source, fallbackSource);
  const userId = String(payload?.user_id || fallbackUserId || "").trim();
  const walletIdRaw = payload?.wallet_id;
  const walletId =
    walletIdRaw === undefined || walletIdRaw === null || walletIdRaw === ""
      ? null
      : Number(walletIdRaw);
  const parsedAmount = Number(payload?.amount);

  if (!title || !category || !Number.isFinite(parsedAmount)) {
    return {
      ok: false,
      message: "title, amount, and category are required",
    };
  }

  if (requireUserId && !userId) {
    return {
      ok: false,
      message: "user_id is required",
    };
  }

  return {
    ok: true,
    value: {
      user_id: userId || null,
      wallet_id: Number.isInteger(walletId) && walletId > 0 ? walletId : null,
      title,
      amount: parsedAmount,
      category,
      festival: festival || null,
      source,
      external_ref: externalRef || null,
      merchant: merchant || null,
      notes: notes || null,
      occurred_at: occurredAt,
    },
  };
}

async function resolveWalletForRequest(userId, walletId) {
  if (walletId) {
    const wallet = await getWalletIfMember(userId, walletId);
    if (!wallet) {
      return null;
    }
    return wallet;
  }

  return ensurePersonalWallet(userId);
}

function hashImportPayload(transactions) {
  const serialized = JSON.stringify(transactions);
  return crypto.createHash("sha256").update(serialized).digest("hex");
}

export async function getTransactionsByUserId(req, res) {
  try {
    const { userId } = req.params;
    const walletId = req.query?.wallet_id ? Number(req.query.wallet_id) : null;
    const limitParam = Number.parseInt(req.query?.limit, 10);
    const limit = Number.isFinite(limitParam)
      ? Math.min(Math.max(limitParam, 1), 500)
      : 150;

    if (walletId) {
      const wallet = await getWalletIfMember(userId, walletId);
      if (!wallet) {
        return res.status(404).json({ message: "Wallet not found" });
      }

      const walletTransactions = await sql`
        SELECT *
        FROM transactions
        WHERE wallet_id = ${wallet.id}
          AND user_id = ${userId}
        ORDER BY COALESCE(occurred_at, created_at) DESC, id DESC
        LIMIT ${limit}
      `;

      return res.status(200).json(walletTransactions);
    }

    const transactions = await sql`
        SELECT *
        FROM transactions
        WHERE user_id = ${userId}
        ORDER BY COALESCE(occurred_at, created_at) DESC, id DESC
        LIMIT ${limit}
      `;

    res.status(200).json(transactions);
  } catch (error) {
    console.log("Error getting the transactions", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function createTransaction(req, res) {
  try {
    const normalized = normalizeTransactionPayload(req.body, {
      requireUserId: true,
      fallbackSource: "manual",
    });

    if (!normalized.ok) {
      return res.status(400).json({ message: normalized.message });
    }

    const payload = normalized.value;
    const wallet = await resolveWalletForRequest(
      payload.user_id,
      payload.wallet_id,
    );
    if (!wallet) {
      return res
        .status(403)
        .json({ message: "You do not have access to this wallet" });
    }
    payload.wallet_id = wallet.id;

    if (payload.external_ref) {
      const existing = await sql`
        SELECT *
        FROM transactions
        WHERE wallet_id = ${payload.wallet_id}
          AND external_ref = ${payload.external_ref}
        LIMIT 1
      `;

      if (existing.length > 0) {
        return res.status(200).json({
          ...existing[0],
          deduplicated: true,
          message: "Transaction already exists for this external_ref",
        });
      }
    }

    const transaction = await sql`
      INSERT INTO transactions(
        user_id,
        wallet_id,
        created_by,
        title,
        amount,
        category,
        festival,
        source,
        external_ref,
        merchant,
        notes,
        occurred_at
      )
      VALUES (
        ${payload.user_id},
        ${payload.wallet_id},
        ${payload.user_id},
        ${payload.title},
        ${payload.amount},
        ${payload.category},
        ${payload.festival},
        ${payload.source},
        ${payload.external_ref},
        ${payload.merchant},
        ${payload.notes},
        ${payload.occurred_at}
      )
      RETURNING *
    `;

    console.log(transaction);
    res.status(201).json(transaction[0]);
  } catch (error) {
    console.log("Error creating the transaction", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function createTransactionsBulk(req, res) {
  try {
    const userId = String(req.body?.user_id || "").trim();
    const idempotencyKey = String(req.body?.idempotency_key || "").trim();
    const source = normalizeSource(req.body?.source, "bulk");
    const walletId = req.body?.wallet_id ? Number(req.body.wallet_id) : null;
    const inputTransactions = Array.isArray(req.body?.transactions)
      ? req.body.transactions
      : [];

    if (!userId) {
      return res.status(400).json({ message: "user_id is required" });
    }

    const wallet = await resolveWalletForRequest(userId, walletId);
    if (!wallet) {
      return res
        .status(403)
        .json({ message: "You do not have access to this wallet" });
    }

    if (inputTransactions.length === 0) {
      return res
        .status(400)
        .json({ message: "transactions array is required" });
    }

    if (inputTransactions.length > 500) {
      return res
        .status(400)
        .json({ message: "Max 500 transactions per request" });
    }

    const payloadHash = hashImportPayload(inputTransactions);

    if (idempotencyKey) {
      const existingKey = await sql`
        SELECT response
        FROM import_idempotency_keys
        WHERE user_id = ${userId} AND idempotency_key = ${idempotencyKey}
        LIMIT 1
      `;

      if (existingKey.length > 0) {
        return res.status(200).json({
          ...existingKey[0].response,
          replayed: true,
          idempotency_key: idempotencyKey,
        });
      }
    }

    let insertedCount = 0;
    let duplicateCount = 0;
    let invalidCount = 0;
    const inserted = [];
    const errors = [];
    const inRequestRefs = new Set();

    for (let index = 0; index < inputTransactions.length; index += 1) {
      const item = inputTransactions[index];
      const normalized = normalizeTransactionPayload(item, {
        requireUserId: false,
        fallbackUserId: userId,
        fallbackSource: source,
      });

      if (!normalized.ok) {
        invalidCount += 1;
        errors.push({ index, message: normalized.message });
        continue;
      }

      const payload = normalized.value;

      if (payload.external_ref) {
        const lowerRef = payload.external_ref.toLowerCase();
        if (inRequestRefs.has(lowerRef)) {
          duplicateCount += 1;
          continue;
        }
        inRequestRefs.add(lowerRef);

        const existing = await sql`
          SELECT id
          FROM transactions
          WHERE wallet_id = ${wallet.id}
            AND external_ref = ${payload.external_ref}
          LIMIT 1
        `;

        if (existing.length > 0) {
          duplicateCount += 1;
          continue;
        }
      }

      const created = await sql`
        INSERT INTO transactions(
          user_id,
          wallet_id,
          created_by,
          title,
          amount,
          category,
          festival,
          source,
          external_ref,
          merchant,
          notes,
          occurred_at
        )
        VALUES (
          ${payload.user_id},
          ${wallet.id},
          ${userId},
          ${payload.title},
          ${payload.amount},
          ${payload.category},
          ${payload.festival},
          ${payload.source},
          ${payload.external_ref},
          ${payload.merchant},
          ${payload.notes},
          ${payload.occurred_at}
        )
        RETURNING *
      `;

      insertedCount += 1;
      inserted.push(created[0]);
    }

    const responsePayload = {
      user_id: userId,
      inserted_count: insertedCount,
      duplicate_count: duplicateCount,
      invalid_count: invalidCount,
      total_received: inputTransactions.length,
      inserted,
      errors,
      idempotency_key: idempotencyKey || null,
      request_hash: payloadHash,
    };

    if (idempotencyKey) {
      await sql`
        INSERT INTO import_idempotency_keys(user_id, idempotency_key, request_hash, response)
        VALUES (${userId}, ${idempotencyKey}, ${payloadHash}, ${JSON.stringify(responsePayload)})
      `;
    }

    res.status(201).json(responsePayload);
  } catch (error) {
    if (error?.code === "23505") {
      return res.status(409).json({
        message: "Duplicate idempotency key for this user",
      });
    }
    console.log("Error creating bulk transactions", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

// New: get transactions for a specific festival
export async function getTransactionsByFestival(req, res) {
  try {
    const { userId, festival } = req.params;

    const transactions = await sql`
      SELECT * FROM transactions
      WHERE user_id = ${userId} AND festival = ${festival}
      ORDER BY created_at DESC
    `;

    res.status(200).json(transactions);
  } catch (error) {
    console.log("Error getting the festival transactions", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

// New: summary scoped to a festival
export async function getFestivalSummary(req, res) {
  try {
    const { userId, festival } = req.params;

    const incomeResult = await sql`
      SELECT COALESCE(SUM(amount), 0) as income FROM transactions
      WHERE user_id = ${userId} AND festival = ${festival} AND amount > 0
    `;

    const expensesResult = await sql`
      SELECT COALESCE(SUM(amount), 0) as expenses FROM transactions
      WHERE user_id = ${userId} AND festival = ${festival} AND amount < 0
    `;

    res.status(200).json({
      income: incomeResult[0].income,
      expenses: expensesResult[0].expenses,
      net:
        (parseFloat(incomeResult[0].income) || 0) +
        (parseFloat(expensesResult[0].expenses) || 0),
    });
  } catch (error) {
    console.log("Error getting festival summary", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function updateTransaction(req, res) {
  try {
    const { id } = req.params;
    const normalized = normalizeTransactionPayload(req.body, {
      requireUserId: false,
      fallbackSource: "manual",
    });

    if (isNaN(parseInt(id))) {
      return res.status(400).json({ message: "Invalid transaction ID" });
    }

    if (!normalized.ok) {
      return res.status(400).json({ message: normalized.message });
    }

    const payload = normalized.value;

    const result = await sql`
      UPDATE transactions
      SET title = ${payload.title},
          amount = ${payload.amount},
          category = ${payload.category},
          festival = ${payload.festival},
          source = ${payload.source},
          external_ref = ${payload.external_ref},
          merchant = ${payload.merchant},
          notes = ${payload.notes},
          occurred_at = ${payload.occurred_at}
      WHERE id = ${id}
      RETURNING *
    `;

    if (result.length === 0) {
      return res.status(404).json({ message: "Transaction not found" });
    }

    res.status(200).json(result[0]);
  } catch (error) {
    console.log("Error updating the transaction", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function getTransactionById(req, res) {
  try {
    const { id } = req.params;

    if (isNaN(parseInt(id))) {
      return res.status(400).json({ message: "Invalid transaction ID" });
    }

    const result = await sql`
      SELECT * FROM transactions WHERE id = ${id}
    `;

    if (result.length === 0) {
      return res.status(404).json({ message: "Transaction not found" });
    }

    res.status(200).json(result[0]);
  } catch (error) {
    console.log("Error getting the transaction", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function deleteTransaction(req, res) {
  try {
    const { id } = req.params;

    if (isNaN(parseInt(id))) {
      return res.status(400).json({ message: "Invalid transaction ID" });
    }

    const existing = await sql`
      SELECT id, category
      FROM transactions
      WHERE id = ${id}
      LIMIT 1
    `;

    if (existing.length === 0) {
      return res.status(404).json({ message: "Transaction not found" });
    }

    const category = String(existing[0].category || "")
      .trim()
      .toLowerCase();
    if (category === "transfer") {
      return res.status(400).json({
        message: "Transfer transactions cannot be deleted",
      });
    }

    const result = await sql`
      DELETE FROM transactions WHERE id = ${id} RETURNING *
    `;

    if (result.length === 0) {
      return res.status(404).json({ message: "Transaction not found" });
    }

    res.status(200).json({ message: "Transaction deleted successfully" });
  } catch (error) {
    console.log("Error deleting the transaction", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function deleteAllTransactionsByUserId(req, res) {
  try {
    const { userId } = req.params;
    const walletId = req.query?.wallet_id ? Number(req.query.wallet_id) : null;

    if (walletId) {
      const wallet = await getWalletIfMember(userId, walletId);
      if (!wallet) {
        return res.status(404).json({ message: "Wallet not found" });
      }

      const result = await sql`
        DELETE FROM transactions
        WHERE wallet_id = ${wallet.id}
          AND user_id = ${userId}
          AND LOWER(COALESCE(category, '')) <> 'transfer'
        RETURNING id
      `;

      return res.status(200).json({
        message: "All wallet transactions deleted successfully",
        deletedCount: result.length,
      });
    }

    const result = await sql`
      DELETE FROM transactions
      WHERE user_id = ${userId}
        AND LOWER(COALESCE(category, '')) <> 'transfer'
      RETURNING id
    `;

    res.status(200).json({
      message: "All transactions deleted successfully",
      deletedCount: result.length,
    });
  } catch (error) {
    console.log("Error deleting all transactions for user", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function getSummaryByUserId(req, res) {
  try {
    const { userId } = req.params;
    const walletId = req.query?.wallet_id ? Number(req.query.wallet_id) : null;

    if (walletId) {
      const wallet = await getWalletIfMember(userId, walletId);
      if (!wallet) {
        return res.status(404).json({ message: "Wallet not found" });
      }

      const balanceResult = await sql`
        SELECT COALESCE(SUM(amount), 0) as balance FROM transactions WHERE wallet_id = ${wallet.id}
      `;

      const incomeResult = await sql`
        SELECT COALESCE(SUM(amount), 0) as income FROM transactions
        WHERE wallet_id = ${wallet.id}
          AND amount > 0
          AND LOWER(COALESCE(category, '')) <> 'transfer'
      `;

      const expensesResult = await sql`
        SELECT COALESCE(SUM(amount), 0) as expenses FROM transactions
        WHERE wallet_id = ${wallet.id}
          AND amount < 0
          AND LOWER(COALESCE(category, '')) <> 'transfer'
      `;

      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth() + 1;
      const startDate = `${currentYear}-${String(currentMonth).padStart(2, "0")}-01`;
      const lastDay = new Date(currentYear, currentMonth, 0).getDate();
      const endDate = `${currentYear}-${String(currentMonth).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

      const monthlySpendingResult = await sql`
        SELECT COALESCE(SUM(ABS(amount)), 0) as monthly_spending
        FROM transactions
        WHERE wallet_id = ${wallet.id}
          AND amount < 0
          AND LOWER(COALESCE(category, '')) <> 'transfer'
          AND created_at >= ${startDate}
          AND created_at <= ${endDate}
      `;

      const monthlySpending =
        parseFloat(monthlySpendingResult[0].monthly_spending) || 0;

      return res.status(200).json({
        balance: balanceResult[0].balance,
        income: incomeResult[0].income,
        expenses: expensesResult[0].expenses,
        monthly_budget: 0,
        monthly_spending: monthlySpending,
        is_over_budget: false,
        remaining_budget: 0,
      });
    }

    const balanceResult = await sql`
      SELECT COALESCE(SUM(amount), 0) as balance FROM transactions WHERE user_id = ${userId}
    `;

    const incomeResult = await sql`
      SELECT COALESCE(SUM(amount), 0) as income FROM transactions
      WHERE user_id = ${userId}
        AND amount > 0
        AND LOWER(COALESCE(category, '')) <> 'transfer'
    `;

    const expensesResult = await sql`
      SELECT COALESCE(SUM(amount), 0) as expenses FROM transactions
      WHERE user_id = ${userId}
        AND amount < 0
        AND LOWER(COALESCE(category, '')) <> 'transfer'
    `;

    // Get current month spending and budget
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    const startDate = `${currentYear}-${String(currentMonth).padStart(
      2,
      "0",
    )}-01`;
    // Get last day of the month
    const lastDay = new Date(currentYear, currentMonth, 0).getDate();
    const endDate = `${currentYear}-${String(currentMonth).padStart(
      2,
      "0",
    )}-${String(lastDay).padStart(2, "0")}`;

    const monthlySpendingResult = await sql`
      SELECT COALESCE(SUM(ABS(amount)), 0) as monthly_spending
      FROM transactions
      WHERE user_id = ${userId}
        AND amount < 0
        AND LOWER(COALESCE(category, '')) <> 'transfer'
        AND created_at >= ${startDate}
        AND created_at <= ${endDate}
    `;

    const budgetResult = await sql`
      SELECT monthly_budget FROM budgets WHERE user_id = ${userId}
    `;

    const monthlySpending =
      parseFloat(monthlySpendingResult[0].monthly_spending) || 0;
    const monthlyBudget =
      budgetResult.length > 0 ? parseFloat(budgetResult[0].monthly_budget) : 0;

    res.status(200).json({
      balance: balanceResult[0].balance,
      income: incomeResult[0].income,
      expenses: expensesResult[0].expenses,
      monthly_budget: monthlyBudget,
      monthly_spending: monthlySpending,
      is_over_budget: monthlySpending > monthlyBudget,
      remaining_budget: monthlyBudget - monthlySpending,
    });
  } catch (error) {
    console.log("Error gettin the summary", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function exportTransactionsPdf(req, res) {
  try {
    const { userId } = req.params;
    const walletId = req.query?.wallet_id ? Number(req.query.wallet_id) : null;
    const limitParam = parseInt(req.query.limit, 10);
    const limit = Number.isFinite(limitParam)
      ? Math.min(Math.max(limitParam, 1), 200)
      : 50;
    const rawEmail =
      typeof req.query.email === "string" ? req.query.email.trim() : "";
    const userEmail = rawEmail || "Not provided";

    let transactions;
    if (walletId) {
      const wallet = await getWalletIfMember(userId, walletId);
      if (!wallet) {
        return res.status(404).json({ message: "Wallet not found" });
      }

      transactions = await sql`
        SELECT id, title, amount, category, festival, created_at
        FROM transactions
        WHERE wallet_id = ${wallet.id}
        ORDER BY created_at DESC
        LIMIT ${limit}
      `;
    } else {
      transactions = await sql`
        SELECT id, title, amount, category, festival, created_at
        FROM transactions
        WHERE user_id = ${userId}
        ORDER BY created_at DESC
        LIMIT ${limit}
      `;
    }

    if (transactions.length === 0) {
      return res
        .status(404)
        .json({ message: "No transactions found to export" });
    }

    const now = new Date();
    const filename = `moneymap-transactions-${formatFileDate(now)}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

    const doc = new PDFDocument({ margin: 40, size: "A4" });
    doc.pipe(res);

    doc
      .font("Helvetica-Bold")
      .fontSize(16)
      .fillColor("#0F172A")
      .text("MoneyMap Transactions Report", { align: "left" });

    doc.moveDown(0.25);

    doc
      .fontSize(10)
      .fillColor("#444444")
      .text(`Email: ${userEmail}`)
      .text(`Generated: ${formatReadableDateTime(now)}`)
      .text(`Records included: ${transactions.length}`);

    doc.moveDown();
    doc.fillColor("#000000");

    drawTransactionTable(doc, transactions);

    doc.end();
  } catch (error) {
    console.log("Error exporting transactions PDF", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

function drawTransactionTable(doc, transactions) {
  const columnGap = 5;
  const columns = [
    { key: "serial", label: "#", width: 32, align: "left" },
    { key: "title", label: "Title", width: 152, align: "left" },
    { key: "category", label: "Category", width: 86, align: "left" },
    { key: "festival", label: "Festival", width: 80, align: "left" },
    { key: "created_at", label: "Date & Time", width: 88, align: "left" },
    { key: "amount", label: "Amount", width: 52, align: "right" },
  ];

  let y = doc.y;
  drawTableHeader(doc, columns, y, columnGap);
  y += 24;

  doc.font("Helvetica").fontSize(10);

  transactions.forEach((transaction, index) => {
    if (y > doc.page.height - doc.page.margins.bottom - 28) {
      doc.addPage();
      y = doc.page.margins.top;
      drawTableHeader(doc, columns, y, columnGap);
      y += 24;
    }

    const rowFill = index % 2 === 0 ? "#F8FAFC" : "#FFFFFF";
    drawRowBackground(doc, y, rowFill);
    doc.fillColor("#000000");

    let x = doc.page.margins.left;
    columns.forEach((column, columnIndex) => {
      const value = formatColumnValue(column.key, transaction, index);
      if (column.key === "amount") {
        const amount = Number(transaction.amount) || 0;
        doc.fillColor(amount >= 0 ? "#166534" : "#B91C1C");
      } else {
        doc.fillColor("#111827");
      }
      doc.text(value, x + 4, y + 6, {
        width: column.width - 8,
        align: column.align,
      });
      x += column.width;
      if (columnIndex < columns.length - 1) {
        x += columnGap;
      }
    });

    y += 26;
  });
}

function drawTableHeader(doc, columns, y, columnGap) {
  doc.font("Helvetica-Bold").fontSize(10);
  const xStart = doc.page.margins.left;
  doc
    .rect(xStart, y, doc.page.width - xStart - doc.page.margins.right, 22)
    .fill("#0F172A");
  let x = xStart;
  doc.fillColor("#FFFFFF");
  columns.forEach((column, columnIndex) => {
    doc.text(column.label, x + 4, y + 6, {
      width: column.width - 8,
      align: column.align,
    });
    x += column.width;
    if (columnIndex < columns.length - 1) {
      x += columnGap;
    }
  });
  doc.fillColor("#000000");
}

function drawRowBackground(doc, y, color) {
  const xStart = doc.page.margins.left;
  const width = doc.page.width - xStart - doc.page.margins.right;
  doc.save();
  doc.rect(xStart, y, width, 26).fill(color);
  doc.rect(xStart, y, width, 26).strokeColor("#E5E7EB").lineWidth(0.4).stroke();
  doc.restore();
}

function formatColumnValue(key, transaction, index) {
  if (key === "serial") {
    return String(index + 1);
  }

  if (key === "amount") {
    const amount = Number(transaction.amount) || 0;
    return `${amount >= 0 ? "+" : "-"}Rs ${Math.abs(amount).toFixed(2)}`;
  }

  if (key === "created_at") {
    const date = transaction.created_at
      ? new Date(transaction.created_at)
      : new Date();
    return formatShortDateTime(date);
  }

  if (key === "festival") {
    return transaction.festival || "-";
  }

  return transaction[key] ?? "-";
}

function formatReadableDateTime(date) {
  const formatter = new Intl.DateTimeFormat("en-IN", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
  return formatter.format(date);
}

function formatShortDateTime(date) {
  const formatter = new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  return formatter.format(date);
}

function formatFileDate(date) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}_${hh}-${min}`;
}
