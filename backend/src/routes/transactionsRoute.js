import express from "express";
import {
  createTransaction,
  createTransactionsBulk,
  deleteTransaction,
  updateTransaction,
  getTransactionById,
  getSummaryByUserId,
  getTransactionsByUserId,
  getTransactionsByFestival,
  getFestivalSummary,
  exportTransactionsPdf,
  deleteAllTransactionsByUserId,
} from "../controllers/transactionsController.js";

const router = express.Router();

router.post("/", createTransaction);
router.post("/bulk", createTransactionsBulk);
router.get("/summary/:userId", getSummaryByUserId);
router.get("/festival-summary/:festival/:userId", getFestivalSummary);
router.get("/festival/:festival/:userId", getTransactionsByFestival);
router.get("/detail/:id", getTransactionById);
router.put("/:id", updateTransaction);
router.get("/:userId/export/pdf", exportTransactionsPdf);
router.get("/:userId", getTransactionsByUserId);
router.delete("/user/:userId", deleteAllTransactionsByUserId);
router.delete("/:id", deleteTransaction);

export default router;
