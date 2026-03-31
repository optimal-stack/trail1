import { useCallback, useState } from "react";
import { Alert } from "react-native";
import { API_URL } from "../constants/api";

export const useTransactionImport = () => {
  const [isImporting, setIsImporting] = useState(false);

  const parseApiResponse = async (response) => {
    const contentType = response.headers.get("content-type") || "";
    const rawText = await response.text();

    let data = null;
    if (rawText) {
      if (contentType.includes("application/json")) {
        try {
          data = JSON.parse(rawText);
        } catch {
          data = null;
        }
      } else {
        try {
          data = JSON.parse(rawText);
        } catch {
          data = null;
        }
      }
    }

    return { data, rawText };
  };

  const fallbackToSingleCreate = async ({ userId, walletId, transactions }) => {
    let insertedCount = 0;
    let invalidCount = 0;
    const inserted = [];
    const errors = [];

    for (let index = 0; index < transactions.length; index += 1) {
      const tx = transactions[index];
      try {
        const response = await fetch(`${API_URL}/transactions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            user_id: userId,
            wallet_id: walletId || null,
            title: tx.title,
            amount: tx.amount,
            category: tx.category,
            festival: tx.festival || null,
          }),
        });

        const { data, rawText } = await parseApiResponse(response);
        if (!response.ok) {
          invalidCount += 1;
          errors.push({
            index,
            message:
              data?.message ||
              `Failed to import row ${index + 1}${rawText ? `: ${rawText.slice(0, 120)}` : ""}`,
          });
          continue;
        }

        insertedCount += 1;
        inserted.push(data || { index });
      } catch (error) {
        invalidCount += 1;
        errors.push({
          index,
          message: error.message || "Unknown import error",
        });
      }
    }

    return {
      inserted_count: insertedCount,
      duplicate_count: 0,
      invalid_count: invalidCount,
      total_received: transactions.length,
      inserted,
      errors,
      compatibility_mode: "single-create-fallback",
    };
  };

  const importTransactions = useCallback(
    async ({
      userId,
      walletId = null,
      transactions,
      source = "csv",
      idempotencyKey = null,
    }) => {
      if (!userId) {
        throw new Error("userId is required for import");
      }

      if (!Array.isArray(transactions) || transactions.length === 0) {
        throw new Error("transactions must be a non-empty array");
      }

      setIsImporting(true);
      try {
        const response = await fetch(`${API_URL}/transactions/bulk`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            user_id: userId,
            wallet_id: walletId || null,
            source,
            idempotency_key: idempotencyKey,
            transactions,
          }),
        });

        const { data, rawText } = await parseApiResponse(response);

        // Backward compatibility for older backend deployments that don't have /bulk.
        if (
          response.status === 404 &&
          typeof rawText === "string" &&
          rawText.includes("Cannot POST /api/transactions/bulk")
        ) {
          const fallbackResult = await fallbackToSingleCreate({
            userId,
            walletId,
            transactions,
          });

          Alert.alert(
            "Using compatibility mode",
            "Bulk import endpoint not deployed yet. Imported using single-create mode.",
          );

          return fallbackResult;
        }

        if (!response.ok) {
          const detail = rawText ? ` (${rawText.slice(0, 120)})` : "";
          throw new Error(
            data?.message ||
              `Failed to import transactions: HTTP ${response.status}${detail}`,
          );
        }

        return data || {};
      } catch (error) {
        Alert.alert(
          "Import failed",
          error.message || "Unable to import transactions",
        );
        throw error;
      } finally {
        setIsImporting(false);
      }
    },
    [],
  );

  return {
    importTransactions,
    isImporting,
  };
};
