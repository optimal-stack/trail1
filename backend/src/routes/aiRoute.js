import express from "express";
import {
  categorizeTransaction,
  categorizeTransactionsBatch,
  generateAiInsights,
  parseReceiptText,
} from "../controllers/aiController.js";

const router = express.Router();

router.post("/categorize", categorizeTransaction);
router.post("/categorize-batch", categorizeTransactionsBatch);
router.post("/insights", generateAiInsights);
router.post("/receipt-parse", parseReceiptText);

export default router;
