import * as XLSX from "xlsx";

const DEFAULT_CATEGORY = "Other";

const CATEGORY_KEYWORDS = [
  {
    category: "Food & Drinks",
    keywords: ["food", "restaurant", "zomato", "swiggy", "cafe", "coffee"],
  },
  {
    category: "Transportation",
    keywords: [
      "uber",
      "ola",
      "fuel",
      "petrol",
      "diesel",
      "taxi",
      "metro",
      "bus",
    ],
  },
  {
    category: "Shopping",
    keywords: ["amazon", "flipkart", "shopping", "mall", "store"],
  },
  {
    category: "Bills",
    keywords: [
      "bill",
      "recharge",
      "electricity",
      "water",
      "internet",
      "rent",
      "emi",
    ],
  },
  {
    category: "Entertainment",
    keywords: ["movie", "netflix", "spotify", "game", "entertainment"],
  },
  {
    category: "Income",
    keywords: ["salary", "credit", "refund", "bonus", "interest"],
  },
];

function splitCsvLine(line) {
  const cells = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    const next = line[i + 1];

    if (char === '"' && inQuotes && next === '"') {
      current += '"';
      i += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }

    if (char === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
      continue;
    }

    current += char;
  }

  cells.push(current.trim());
  return cells;
}

function normalizeHeader(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function detectColumnIndex(headers, candidates) {
  for (let i = 0; i < headers.length; i += 1) {
    const normalized = normalizeHeader(headers[i]);
    if (candidates.includes(normalized)) {
      return i;
    }
  }
  return -1;
}

function parseAmount(rawValue) {
  if (rawValue === undefined || rawValue === null) return NaN;
  const cleaned = String(rawValue)
    .replace(/,/g, "")
    .replace(/rs\.?/gi, "")
    .replace(/inr/gi, "")
    .trim();
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function inferCategory(title, merchant, fallbackCategory) {
  if (fallbackCategory) return fallbackCategory;

  const haystack = `${title || ""} ${merchant || ""}`.toLowerCase();
  for (const rule of CATEGORY_KEYWORDS) {
    if (rule.keywords.some((keyword) => haystack.includes(keyword))) {
      return rule.category;
    }
  }
  return DEFAULT_CATEGORY;
}

function computeSignedAmount({ amount, debit, credit, type }) {
  const parsedAmount = parseAmount(amount);
  const parsedDebit = parseAmount(debit);
  const parsedCredit = parseAmount(credit);
  const normalizedType = String(type || "").toLowerCase();

  if (Number.isFinite(parsedDebit) && parsedDebit > 0)
    return -Math.abs(parsedDebit);
  if (Number.isFinite(parsedCredit) && parsedCredit > 0)
    return Math.abs(parsedCredit);

  if (!Number.isFinite(parsedAmount)) return NaN;

  if (normalizedType.includes("income") || normalizedType.includes("credit")) {
    return Math.abs(parsedAmount);
  }

  if (normalizedType.includes("expense") || normalizedType.includes("debit")) {
    return -Math.abs(parsedAmount);
  }

  return parsedAmount;
}

function buildParsedRows(headers, dataRows) {
  const normalizedHeaders = headers.map((header) => String(header || ""));

  const indices = {
    title: detectColumnIndex(normalizedHeaders, [
      "title",
      "description",
      "narration",
      "details",
      "particulars",
      "remark",
    ]),
    amount: detectColumnIndex(normalizedHeaders, ["amount", "amt", "value"]),
    debit: detectColumnIndex(normalizedHeaders, [
      "debit",
      "withdrawal",
      "debitamount",
    ]),
    credit: detectColumnIndex(normalizedHeaders, [
      "credit",
      "deposit",
      "creditamount",
    ]),
    category: detectColumnIndex(normalizedHeaders, [
      "category",
      "typecategory",
    ]),
    date: detectColumnIndex(normalizedHeaders, [
      "date",
      "transactiondate",
      "valuedate",
      "datetime",
      "timestamp",
    ]),
    merchant: detectColumnIndex(normalizedHeaders, [
      "merchant",
      "payee",
      "shop",
      "vendor",
      "counterparty",
    ]),
    notes: detectColumnIndex(normalizedHeaders, [
      "notes",
      "note",
      "remarks",
      "comment",
    ]),
    externalRef: detectColumnIndex(normalizedHeaders, [
      "externalref",
      "reference",
      "ref",
      "transactionid",
      "id",
      "utr",
    ]),
    type: detectColumnIndex(normalizedHeaders, [
      "type",
      "transactiontype",
      "drcr",
      "debitcredit",
    ]),
  };

  const rows = dataRows.map((cellsRaw, idx) => {
    const cells = Array.isArray(cellsRaw)
      ? cellsRaw.map((cell) => String(cell ?? "").trim())
      : [];
    const lineNumber = idx + 2;

    const title = indices.title >= 0 ? cells[indices.title] : "";
    const merchant = indices.merchant >= 0 ? cells[indices.merchant] : "";
    const categoryFromCsv =
      indices.category >= 0 ? cells[indices.category] : "";

    const signedAmount = computeSignedAmount({
      amount: indices.amount >= 0 ? cells[indices.amount] : undefined,
      debit: indices.debit >= 0 ? cells[indices.debit] : undefined,
      credit: indices.credit >= 0 ? cells[indices.credit] : undefined,
      type: indices.type >= 0 ? cells[indices.type] : undefined,
    });

    const normalizedTitle = String(title || merchant || "").trim();
    const normalizedCategory = inferCategory(
      normalizedTitle,
      merchant,
      String(categoryFromCsv || "").trim(),
    );

    const parsed = {
      title: normalizedTitle,
      amount: signedAmount,
      category: normalizedCategory || DEFAULT_CATEGORY,
      occurred_at: indices.date >= 0 ? cells[indices.date] : null,
      merchant: merchant ? String(merchant).trim() : null,
      notes:
        indices.notes >= 0
          ? String(cells[indices.notes] || "").trim() || null
          : null,
      external_ref:
        indices.externalRef >= 0
          ? String(cells[indices.externalRef] || "").trim() ||
            `line-${lineNumber}`
          : `line-${lineNumber}`,
    };

    const errors = [];
    if (!parsed.title) errors.push("Missing title/description");
    if (!Number.isFinite(parsed.amount) || parsed.amount === 0) {
      errors.push("Invalid amount");
    }

    return {
      lineNumber,
      raw: cells.join(","),
      parsed,
      isValid: errors.length === 0,
      errors,
    };
  });

  const validRows = rows.filter((row) => row.isValid);
  const invalidRows = rows.filter((row) => !row.isValid);

  return {
    rows,
    validRows,
    invalidRows,
    message: "",
  };
}

export function parseTransactionsFromCsv(csvText) {
  const lines = String(csvText || "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return {
      rows: [],
      validRows: [],
      invalidRows: [],
      message: "CSV file needs a header and at least one data row.",
    };
  }

  const headers = splitCsvLine(lines[0]);
  const dataRows = lines.slice(1).map((line) => splitCsvLine(line));

  return buildParsedRows(headers, dataRows);
}

export function parseTransactionsFromSpreadsheet(base64Data) {
  try {
    const workbook = XLSX.read(base64Data, { type: "base64" });
    const firstSheetName = workbook.SheetNames[0];

    if (!firstSheetName) {
      return {
        rows: [],
        validRows: [],
        invalidRows: [],
        message: "Spreadsheet has no sheets.",
      };
    }

    const sheet = workbook.Sheets[firstSheetName];
    const matrix = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      raw: false,
      defval: "",
      blankrows: false,
    });

    if (!Array.isArray(matrix) || matrix.length < 2) {
      return {
        rows: [],
        validRows: [],
        invalidRows: [],
        message: "Spreadsheet needs a header and at least one data row.",
      };
    }

    const headers = matrix[0];
    const dataRows = matrix.slice(1);
    return buildParsedRows(headers, dataRows);
  } catch (error) {
    return {
      rows: [],
      validRows: [],
      invalidRows: [],
      message: error?.message || "Failed to read spreadsheet file.",
    };
  }
}
