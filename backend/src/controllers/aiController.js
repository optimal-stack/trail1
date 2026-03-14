import {
  suggestCategoryHeuristic,
  buildAiInsights,
  parseReceiptTextHeuristic,
} from "../services/aiService.js";

const OPENAI_URL = "https://api.openai.com/v1/chat/completions";

async function tryOpenAiCategorization(payload) {
  const provider = String(process.env.AI_PROVIDER || "").toLowerCase();
  const apiKey = process.env.OPENAI_API_KEY;

  if (provider !== "openai" || !apiKey) return null;

  const prompt = [
    "You are a finance transaction categorizer.",
    "Choose one category from: Food & Drinks, Shopping, Transportation, Entertainment, Bills, Income, Other.",
    'Return strict JSON: {"category": string, "confidence": number, "reason": string, "normalized_merchant": string|null}',
    `title: ${payload.title || ""}`,
    `merchant: ${payload.merchant || ""}`,
    `notes: ${payload.notes || ""}`,
    `amount: ${payload.amount || ""}`,
  ].join("\n");

  const response = await fetch(OPENAI_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      temperature: 0.1,
      messages: [
        { role: "system", content: "Return only valid JSON." },
        { role: "user", content: prompt },
      ],
    }),
  });

  if (!response.ok) return null;

  const data = await response.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) return null;

  try {
    const parsed = JSON.parse(text);
    if (!parsed?.category) return null;
    return {
      category: parsed.category,
      confidence: Number(parsed.confidence) || 0.5,
      reason: parsed.reason || "AI categorization",
      normalized_merchant: parsed.normalized_merchant || null,
      method: "openai",
    };
  } catch {
    return null;
  }
}

export async function categorizeTransaction(req, res) {
  try {
    const payload = req.body || {};

    let suggestion = null;
    try {
      suggestion = await tryOpenAiCategorization(payload);
    } catch {
      suggestion = null;
    }

    if (!suggestion) {
      suggestion = suggestCategoryHeuristic(payload);
    }

    res.status(200).json({
      ...suggestion,
      input: {
        title: payload.title || null,
        merchant: payload.merchant || null,
      },
    });
  } catch (error) {
    console.log("Error in categorizeTransaction", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function categorizeTransactionsBatch(req, res) {
  try {
    const transactions = Array.isArray(req.body?.transactions)
      ? req.body.transactions
      : [];

    if (transactions.length === 0) {
      return res
        .status(400)
        .json({ message: "transactions array is required" });
    }

    if (transactions.length > 500) {
      return res
        .status(400)
        .json({ message: "Max 500 transactions per request" });
    }

    const suggestions = [];
    for (let index = 0; index < transactions.length; index += 1) {
      const tx = transactions[index] || {};
      let suggestion = null;

      try {
        suggestion = await tryOpenAiCategorization(tx);
      } catch {
        suggestion = null;
      }

      if (!suggestion) {
        suggestion = suggestCategoryHeuristic(tx);
      }

      suggestions.push({ index, ...suggestion });
    }

    res.status(200).json({ count: suggestions.length, suggestions });
  } catch (error) {
    console.log("Error in categorizeTransactionsBatch", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function generateAiInsights(req, res) {
  try {
    const { summary, category_breakdown, trends, period } = req.body || {};
    const insights = buildAiInsights({
      summary,
      category_breakdown,
      trends,
      period,
    });

    res.status(200).json({
      period: period || "month",
      insights,
      generated_at: new Date().toISOString(),
      method: "heuristic-ai",
    });
  } catch (error) {
    console.log("Error in generateAiInsights", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function parseReceiptText(req, res) {
  try {
    const ocrText = req.body?.ocr_text;
    if (!ocrText || !String(ocrText).trim()) {
      return res.status(400).json({ message: "ocr_text is required" });
    }

    const parsed = parseReceiptTextHeuristic(ocrText);
    res.status(200).json(parsed);
  } catch (error) {
    console.log("Error in parseReceiptText", error);
    res.status(500).json({ message: "Internal server error" });
  }
}
