const CATEGORY_RULES = [
  {
    category: "Food & Drinks",
    keywords: [
      "food",
      "restaurant",
      "zomato",
      "swiggy",
      "cafe",
      "coffee",
      "dinner",
      "lunch",
      "breakfast",
    ],
  },
  {
    category: "Transportation",
    keywords: [
      "uber",
      "ola",
      "taxi",
      "fuel",
      "petrol",
      "diesel",
      "metro",
      "bus",
      "train",
      "parking",
    ],
  },
  {
    category: "Shopping",
    keywords: [
      "amazon",
      "flipkart",
      "shopping",
      "mall",
      "store",
      "myntra",
      "ajio",
    ],
  },
  {
    category: "Bills",
    keywords: [
      "bill",
      "recharge",
      "electricity",
      "water",
      "internet",
      "wifi",
      "rent",
      "emi",
      "loan",
    ],
  },
  {
    category: "Entertainment",
    keywords: [
      "movie",
      "netflix",
      "spotify",
      "game",
      "concert",
      "party",
      "ott",
    ],
  },
  {
    category: "Income",
    keywords: [
      "salary",
      "bonus",
      "refund",
      "interest",
      "payout",
      "credited",
      "payment received",
    ],
  },
];

function normalizeText(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function titleCase(value) {
  return String(value || "")
    .trim()
    .split(/\s+/)
    .map(
      (token) => token.charAt(0).toUpperCase() + token.slice(1).toLowerCase(),
    )
    .join(" ");
}

export function suggestCategoryHeuristic({
  title,
  merchant,
  notes,
  amount,
  currentCategory,
}) {
  const existingCategory = String(currentCategory || "").trim();
  if (existingCategory && existingCategory.toLowerCase() !== "other") {
    return {
      category: existingCategory,
      confidence: 0.99,
      reason: "Kept existing non-generic category",
      method: "existing",
      normalized_merchant: merchant ? titleCase(merchant) : null,
    };
  }

  const numericAmount = Number(amount);
  const combined = `${normalizeText(title)} ${normalizeText(merchant)} ${normalizeText(notes)}`;

  if (Number.isFinite(numericAmount) && numericAmount > 0) {
    return {
      category: "Income",
      confidence: 0.95,
      reason: "Positive amount is usually income",
      method: "heuristic",
      normalized_merchant: merchant ? titleCase(merchant) : null,
    };
  }

  let best = { category: "Other", score: 0, keyword: null };
  for (const rule of CATEGORY_RULES) {
    let score = 0;
    let matchedKeyword = null;
    for (const keyword of rule.keywords) {
      if (combined.includes(keyword)) {
        score += 1;
        matchedKeyword = matchedKeyword || keyword;
      }
    }

    if (score > best.score) {
      best = {
        category: rule.category,
        score,
        keyword: matchedKeyword,
      };
    }
  }

  if (best.score > 0) {
    const confidence = Math.min(0.92, 0.55 + best.score * 0.12);
    return {
      category: best.category,
      confidence,
      reason: `Matched keyword '${best.keyword}'`,
      method: "heuristic",
      normalized_merchant: merchant ? titleCase(merchant) : null,
    };
  }

  return {
    category: "Other",
    confidence: 0.35,
    reason: "No strong keyword signal",
    method: "heuristic",
    normalized_merchant: merchant ? titleCase(merchant) : null,
  };
}

export function buildAiInsights({
  summary,
  category_breakdown,
  trends,
  period,
}) {
  const insights = [];
  const toNumber = (value) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const income = toNumber(summary?.total_income);
  const expenses = toNumber(summary?.total_expenses);
  const net = income - expenses;

  const topCategory = (category_breakdown || [])[0];
  if (topCategory && expenses > 0) {
    const share = (toNumber(topCategory.total_spent) / expenses) * 100;
    insights.push(
      `${topCategory.category} contributes ${share.toFixed(1)}% of your spending in this ${period || "selected"} period.`,
    );
  }

  if (income > 0) {
    const burnRate = (expenses / income) * 100;
    if (burnRate >= 90) {
      insights.push(
        `High burn rate at ${burnRate.toFixed(1)}%. Consider reducing non-essential spending this week.`,
      );
    } else if (burnRate <= 65) {
      insights.push(
        `Healthy burn rate at ${burnRate.toFixed(1)}%. You are keeping a good buffer.`,
      );
    }
  }

  if (net < 0) {
    insights.push(
      `You are in deficit by Rs ${Math.abs(net).toFixed(2)}. Prioritize variable-cost categories first.`,
    );
  } else if (income > 0) {
    const savingsRate = (net / income) * 100;
    insights.push(
      `Savings rate is ${savingsRate.toFixed(1)}% for this period.`,
    );
  }

  const trendValues = (trends || []).map((point) => toNumber(point.expenses));
  if (trendValues.length >= 6) {
    const recent = trendValues.slice(-3);
    const previous = trendValues.slice(-6, -3);
    const avgRecent = recent.reduce((a, b) => a + b, 0) / recent.length;
    const avgPrev = previous.reduce((a, b) => a + b, 0) / previous.length;

    if (avgPrev > 0) {
      const deltaPct = ((avgRecent - avgPrev) / avgPrev) * 100;
      if (deltaPct >= 20) {
        insights.push(
          `Spending momentum is up ${deltaPct.toFixed(1)}% versus previous window.`,
        );
      } else if (deltaPct <= -15) {
        insights.push(
          `Spending momentum improved by ${Math.abs(deltaPct).toFixed(1)}%. Keep this trend.`,
        );
      }
    }
  }

  if (insights.length === 0) {
    insights.push(
      "Add a few more transactions to unlock better personalized AI insights.",
    );
  }

  return insights;
}

export function parseReceiptTextHeuristic(ocrText) {
  const text = String(ocrText || "");
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const amountMatch =
    text.match(
      /(?:total|amount|grand total|rs|inr)\s*[:\-]?\s*([0-9]+(?:[.,][0-9]{1,2})?)/i,
    ) || text.match(/\b([0-9]{2,6}(?:[.,][0-9]{1,2})?)\b/);
  const amountRaw = amountMatch ? amountMatch[1].replace(/,/g, "") : null;
  const amount = amountRaw ? Number(amountRaw) : null;

  const dateMatch =
    text.match(/\b(\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4})\b/) ||
    text.match(/\b(\d{4}[\/-]\d{1,2}[\/-]\d{1,2})\b/);
  const date = dateMatch ? dateMatch[1] : null;

  const merchantLine = lines.find((line) => /[a-zA-Z]{3,}/.test(line)) || null;
  const merchant = merchantLine
    ? titleCase(merchantLine.replace(/[^a-zA-Z0-9\s&.-]/g, " "))
    : null;

  const categorySuggestion = suggestCategoryHeuristic({
    title: merchant,
    merchant,
    notes: text,
    amount: Number.isFinite(amount) ? -Math.abs(amount) : null,
  });

  return {
    merchant,
    amount,
    date,
    suggested_category: categorySuggestion.category,
    confidence: categorySuggestion.confidence,
    reason: categorySuggestion.reason,
    raw_preview: lines.slice(0, 6).join(" | "),
  };
}
