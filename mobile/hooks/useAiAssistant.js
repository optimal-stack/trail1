import { useCallback } from "react";
import { API_URL } from "../constants/api";

const safeJson = async (response) => {
  const raw = await response.text();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export const useAiAssistant = () => {
  const categorizeTransaction = useCallback(async (payload) => {
    try {
      const response = await fetch(`${API_URL}/ai/categorize`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload || {}),
      });

      const data = await safeJson(response);
      if (!response.ok) {
        throw new Error(data?.message || "AI categorization failed");
      }
      return data;
    } catch (error) {
      console.error("categorizeTransaction failed:", error);
      return null;
    }
  }, []);

  const categorizeTransactionsBatch = useCallback(async (transactions) => {
    try {
      const response = await fetch(`${API_URL}/ai/categorize-batch`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ transactions }),
      });

      const data = await safeJson(response);
      if (!response.ok) {
        throw new Error(data?.message || "AI batch categorization failed");
      }
      return data;
    } catch (error) {
      console.error("categorizeTransactionsBatch failed:", error);
      return null;
    }
  }, []);

  const generateInsights = useCallback(async (analyticsPayload) => {
    try {
      const response = await fetch(`${API_URL}/ai/insights`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(analyticsPayload || {}),
      });

      const data = await safeJson(response);
      if (!response.ok) {
        throw new Error(data?.message || "AI insights generation failed");
      }
      return data;
    } catch (error) {
      console.error("generateInsights failed:", error);
      return null;
    }
  }, []);

  const parseReceiptText = useCallback(async (ocrText) => {
    try {
      const response = await fetch(`${API_URL}/ai/receipt-parse`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ocr_text: ocrText }),
      });

      const data = await safeJson(response);
      if (!response.ok) {
        throw new Error(data?.message || "Receipt parsing failed");
      }
      return data;
    } catch (error) {
      console.error("parseReceiptText failed:", error);
      return null;
    }
  }, []);

  const parseBankStatementPdf = useCallback(async (base64Pdf, fileName) => {
    try {
      const response = await fetch(`${API_URL}/ai/bank-statement-parse`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          base64_pdf: base64Pdf,
          file_name: fileName || null,
        }),
      });

      const data = await safeJson(response);
      if (!response.ok) {
        throw new Error(data?.message || "Bank statement PDF parsing failed");
      }
      return data;
    } catch (error) {
      console.error("parseBankStatementPdf failed:", error);
      return null;
    }
  }, []);

  return {
    categorizeTransaction,
    categorizeTransactionsBatch,
    generateInsights,
    parseReceiptText,
    parseBankStatementPdf,
  };
};
