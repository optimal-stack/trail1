import express from "express";
import {
  getBudget,
  setBudget,
  getMonthlySpending,
} from "../controllers/budgetController.js";

const router = express.Router();

router.get("/:userId", getBudget);
router.post("/:userId", setBudget);
router.get("/:userId/monthly-spending", getMonthlySpending);

export default router;
