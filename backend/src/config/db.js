import { neon } from "@neondatabase/serverless";

import "dotenv/config";

// Creates a SQL connection using our DB URL
export const sql = neon(process.env.DATABASE_URL);

export async function initDB() {
  try {
    await sql`CREATE TABLE IF NOT EXISTS transactions(
      id SERIAL PRIMARY KEY,
      user_id VARCHAR(255) NOT NULL,
      title  VARCHAR(255) NOT NULL,
      amount  DECIMAL(10,2) NOT NULL,
      category VARCHAR(255) NOT NULL,
      festival VARCHAR(255),
      created_at DATE NOT NULL DEFAULT CURRENT_DATE
    )`;

    // Ensure festival column exists in older databases
    await sql`DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'transactions' AND column_name = 'festival'
      ) THEN
        ALTER TABLE transactions ADD COLUMN festival VARCHAR(255);
      END IF;
    END $$;`;

    // Create budget table
    await sql`CREATE TABLE IF NOT EXISTS budgets(
      id SERIAL PRIMARY KEY,
      user_id VARCHAR(255) NOT NULL UNIQUE,
      monthly_budget DECIMAL(10,2) NOT NULL DEFAULT 0,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`;

    // Ensure updated_at column exists (for older databases)
    await sql`DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'budgets' AND column_name = 'updated_at'
      ) THEN
        ALTER TABLE budgets ADD COLUMN updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;
      END IF;
    END $$;`;

    console.log("Database initialized successfully");
    return true;
  } catch (error) {
    console.log("Error initializing DB", error);
    throw error; // Throw error instead of exiting, let server handle it
  }
}
