import { sql } from "../config/db.js";

export async function getBudget(req, res) {
  try {
    const { userId } = req.params;

    const result = await sql`
      SELECT monthly_budget, updated_at FROM budgets WHERE user_id = ${userId}
    `;

    if (result.length === 0) {
      return res.status(200).json({ monthly_budget: 0, updated_at: null });
    }

    res.status(200).json(result[0]);
  } catch (error) {
    console.log("Error getting budget", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function setBudget(req, res) {
  try {
    const { userId } = req.params;
    const { monthly_budget } = req.body;

    if (!userId) {
      return res.status(400).json({ message: "User ID is required" });
    }

    if (monthly_budget === undefined || monthly_budget === null) {
      return res.status(400).json({ message: "Monthly budget is required" });
    }

    const budgetAmount = parseFloat(monthly_budget);
    if (isNaN(budgetAmount) || budgetAmount < 0) {
      return res
        .status(400)
        .json({ message: "Monthly budget must be a positive number" });
    }

    // Ensure budgets table exists (in case it wasn't created during init)
    try {
      await sql`
        CREATE TABLE IF NOT EXISTS budgets(
          id SERIAL PRIMARY KEY,
          user_id VARCHAR(255) NOT NULL UNIQUE,
          monthly_budget DECIMAL(10,2) NOT NULL DEFAULT 0,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
      `;
    } catch (tableError) {
      // Table might already exist, ignore error
      console.log("Budget table check:", tableError.message);
    }

    const result = await sql`
      INSERT INTO budgets (user_id, monthly_budget, updated_at)
      VALUES (${userId}, ${budgetAmount}, CURRENT_TIMESTAMP)
      ON CONFLICT (user_id) 
      DO UPDATE SET monthly_budget = ${budgetAmount}, updated_at = CURRENT_TIMESTAMP
      RETURNING *
    `;

    if (result.length === 0) {
      return res.status(500).json({ message: "Failed to save budget" });
    }

    res.status(200).json(result[0]);
  } catch (error) {
    console.log("Error setting budget", error);
    res.status(500).json({
      message: "Internal server error",
      error: process.env.NODE_ENV === "development" ? error.message : undefined,
    });
  }
}

export async function getMonthlySpending(req, res) {
  try {
    const { userId } = req.params;
    const { year, month } = req.query;

    // Get current month/year if not provided
    const now = new Date();
    const targetYear = year ? parseInt(year) : now.getFullYear();
    const targetMonth = month ? parseInt(month) : now.getMonth() + 1;

    // Calculate start and end of month
    const startDate = `${targetYear}-${String(targetMonth).padStart(
      2,
      "0"
    )}-01`;
    // Get last day of the month
    const lastDay = new Date(targetYear, targetMonth, 0).getDate();
    const endDate = `${targetYear}-${String(targetMonth).padStart(
      2,
      "0"
    )}-${String(lastDay).padStart(2, "0")}`;

    const expensesResult = await sql`
      SELECT COALESCE(SUM(ABS(amount)), 0) as total_spending
      FROM transactions
      WHERE user_id = ${userId}
        AND amount < 0
        AND created_at >= ${startDate}
        AND created_at <= ${endDate}
    `;

    const budgetResult = await sql`
      SELECT monthly_budget FROM budgets WHERE user_id = ${userId}
    `;

    const totalSpending = parseFloat(expensesResult[0].total_spending) || 0;
    const monthlyBudget =
      budgetResult.length > 0 ? parseFloat(budgetResult[0].monthly_budget) : 0;

    res.status(200).json({
      total_spending: totalSpending,
      monthly_budget: monthlyBudget,
      remaining: monthlyBudget - totalSpending,
      is_over_budget: totalSpending > monthlyBudget,
      overspend_amount:
        totalSpending > monthlyBudget ? totalSpending - monthlyBudget : 0,
    });
  } catch (error) {
    console.log("Error getting monthly spending", error);
    res.status(500).json({ message: "Internal server error" });
  }
}
