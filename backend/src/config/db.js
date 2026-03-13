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
      source VARCHAR(50) NOT NULL DEFAULT 'manual',
      external_ref VARCHAR(255),
      merchant VARCHAR(255),
      notes TEXT,
      occurred_at TIMESTAMP,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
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

    await sql`DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'transactions' AND column_name = 'source'
      ) THEN
        ALTER TABLE transactions ADD COLUMN source VARCHAR(50) NOT NULL DEFAULT 'manual';
      END IF;
    END $$;`;

    await sql`DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'transactions' AND column_name = 'external_ref'
      ) THEN
        ALTER TABLE transactions ADD COLUMN external_ref VARCHAR(255);
      END IF;
    END $$;`;

    await sql`DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'transactions' AND column_name = 'merchant'
      ) THEN
        ALTER TABLE transactions ADD COLUMN merchant VARCHAR(255);
      END IF;
    END $$;`;

    await sql`DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'transactions' AND column_name = 'notes'
      ) THEN
        ALTER TABLE transactions ADD COLUMN notes TEXT;
      END IF;
    END $$;`;

    await sql`DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'transactions' AND column_name = 'occurred_at'
      ) THEN
        ALTER TABLE transactions ADD COLUMN occurred_at TIMESTAMP;
      END IF;
    END $$;`;

    await sql`DO $$
    DECLARE created_at_type TEXT;
    BEGIN
      SELECT data_type INTO created_at_type
      FROM information_schema.columns
      WHERE table_name = 'transactions' AND column_name = 'created_at'
      LIMIT 1;

      IF created_at_type = 'date' THEN
        ALTER TABLE transactions
          ALTER COLUMN created_at TYPE TIMESTAMP
          USING created_at::timestamp;
        ALTER TABLE transactions
          ALTER COLUMN created_at SET DEFAULT CURRENT_TIMESTAMP;
      END IF;
    END $$;`;

    await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_user_external_ref_unique
      ON transactions (user_id, external_ref)
      WHERE external_ref IS NOT NULL AND external_ref <> ''`;

    await sql`CREATE INDEX IF NOT EXISTS idx_transactions_user_created_at
      ON transactions (user_id, created_at DESC)`;

    await sql`CREATE INDEX IF NOT EXISTS idx_transactions_user_occurred_at
      ON transactions (user_id, occurred_at DESC)`;

    await sql`CREATE TABLE IF NOT EXISTS import_idempotency_keys(
      id SERIAL PRIMARY KEY,
      user_id VARCHAR(255) NOT NULL,
      idempotency_key VARCHAR(255) NOT NULL,
      request_hash VARCHAR(128),
      response JSONB NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, idempotency_key)
    )`;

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
