const sanitizeAmount = (value) => {
  if (!value) return null;
  const normalized = String(value)
    .replace(/[,\s]/g, "")
    .replace(/[^0-9.\-]/g, "");
  const amount = Number.parseFloat(normalized);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return amount;
};

const pickAmount = (text) => {
  const currencyMatch = text.match(
    /(?:rs\.?|inr|\u20b9)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i,
  );
  if (currencyMatch?.[1]) {
    const amount = sanitizeAmount(currencyMatch[1]);
    if (amount) return amount;
  }

  const genericMatches = [
    ...text.matchAll(/\b([0-9][0-9,]*(?:\.[0-9]{1,2})?)\b/g),
  ]
    .map((match) => sanitizeAmount(match[1]))
    .filter(Boolean)
    .filter((amount) => amount >= 1);

  if (!genericMatches.length) return null;
  return genericMatches[0];
};

const detectDirection = (text) => {
  const debitSignals = [
    "debited",
    "spent",
    "paid",
    "withdrawn",
    "purchase",
    "dr",
    "sent",
  ];
  const creditSignals = [
    "credited",
    "received",
    "deposit",
    "salary",
    "refund",
    "cashback",
    "cr",
  ];

  const debitScore = debitSignals.reduce(
    (score, token) => (text.includes(token) ? score + 1 : score),
    0,
  );
  const creditScore = creditSignals.reduce(
    (score, token) => (text.includes(token) ? score + 1 : score),
    0,
  );

  if (creditScore > debitScore) return false;
  return true;
};

const normalizeMerchant = (merchant) => {
  if (!merchant) return "";
  return merchant
    .replace(/[.*|]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/(?:on|at|avl|bal|ref|utr)\b.*$/i, "")
    .trim();
};

const pickMerchant = (originalText) => {
  const merchantPatterns = [
    /(?:at|to|from)\s+([A-Za-z0-9@&._\- ]{2,50})/i,
    /merchant\s*[:\-]\s*([A-Za-z0-9@&._\- ]{2,50})/i,
    /upi\s*(?:to|from)?\s*([A-Za-z0-9@._\-]{3,50})/i,
  ];

  for (const pattern of merchantPatterns) {
    const match = originalText.match(pattern);
    if (match?.[1]) {
      const cleaned = normalizeMerchant(match[1]);
      if (cleaned.length >= 2) return cleaned;
    }
  }

  return "";
};

const inferCategory = (text, isExpense) => {
  const categoryMap = [
    {
      tokens: ["zomato", "swiggy", "restaurant", "cafe", "food", "grocery"],
      category: "Food & Drinks",
    },
    {
      tokens: [
        "uber",
        "ola",
        "metro",
        "fuel",
        "petrol",
        "diesel",
        "taxi",
        "bus",
        "train",
      ],
      category: "Transportation",
    },
    {
      tokens: ["amazon", "flipkart", "myntra", "shopping", "store", "mall"],
      category: "Shopping",
    },
    {
      tokens: [
        "netflix",
        "spotify",
        "movie",
        "cinema",
        "bookmyshow",
        "entertainment",
      ],
      category: "Entertainment",
    },
    {
      tokens: [
        "electricity",
        "water",
        "bill",
        "recharge",
        "insurance",
        "rent",
        "emi",
        "loan",
      ],
      category: "Bills",
    },
    {
      tokens: ["salary", "interest", "refund", "credited", "cashback"],
      category: "Income",
    },
  ];

  for (const entry of categoryMap) {
    if (entry.tokens.some((token) => text.includes(token))) {
      if (entry.category === "Income") {
        return isExpense ? "Other" : "Income";
      }
      return entry.category;
    }
  }

  if (!isExpense) return "Income";
  return "Other";
};

export const parseSmartEntryText = (rawInput) => {
  const input = String(rawInput || "").trim();
  if (!input) {
    return null;
  }

  const lowered = input.toLowerCase();
  const amount = pickAmount(input);
  const isExpense = detectDirection(lowered);
  const merchant = pickMerchant(input);
  const category = inferCategory(lowered, isExpense);

  const title = merchant || (isExpense ? "Card payment" : "Bank credit");

  return {
    amount,
    isExpense,
    title,
    category,
    merchant,
  };
};
