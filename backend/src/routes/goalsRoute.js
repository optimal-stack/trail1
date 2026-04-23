import express from "express";
import {
  addGoalContribution,
  createGoal,
  deleteGoal,
  getGoalsByUserId,
  updateGoal,
} from "../controllers/goalsController.js";

const router = express.Router();

router.get("/:userId", getGoalsByUserId);
router.post("/", createGoal);
router.put("/:goalId", updateGoal);
router.patch("/:goalId/contribute", addGoalContribution);
router.delete("/:goalId", deleteGoal);

export default router;
