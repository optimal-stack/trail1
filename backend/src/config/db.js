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
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'transactions' AND column_name = 'wallet_id'
      ) THEN
        ALTER TABLE transactions ADD COLUMN wallet_id INTEGER;
      END IF;
    END $$;`;

    await sql`DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'transactions' AND column_name = 'created_by'
      ) THEN
        ALTER TABLE transactions ADD COLUMN created_by VARCHAR(255);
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

    await sql`DROP INDEX IF EXISTS idx_transactions_user_external_ref_unique`;

    await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_wallet_external_ref_unique
      ON transactions (wallet_id, external_ref)
      WHERE external_ref IS NOT NULL AND external_ref <> '' AND wallet_id IS NOT NULL`;

    await sql`CREATE INDEX IF NOT EXISTS idx_transactions_user_created_at
      ON transactions (user_id, created_at DESC)`;

    await sql`CREATE INDEX IF NOT EXISTS idx_transactions_user_occurred_at
      ON transactions (user_id, occurred_at DESC)`;

    await sql`CREATE INDEX IF NOT EXISTS idx_transactions_wallet_created_at
      ON transactions (wallet_id, created_at DESC)`;

    await sql`CREATE INDEX IF NOT EXISTS idx_transactions_wallet_created_by
      ON transactions (wallet_id, created_by)`;

    await sql`CREATE TABLE IF NOT EXISTS wallets(
      id SERIAL PRIMARY KEY,
      owner_user_id VARCHAR(255) NOT NULL,
      name VARCHAR(120) NOT NULL,
      is_personal BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`;

    await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_wallets_owner_personal_unique
      ON wallets (owner_user_id)
      WHERE is_personal = true`;

    await sql`CREATE INDEX IF NOT EXISTS idx_wallets_owner_updated
      ON wallets (owner_user_id, updated_at DESC)`;

    await sql`CREATE TABLE IF NOT EXISTS wallet_members(
      id SERIAL PRIMARY KEY,
      wallet_id INTEGER NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
      user_id VARCHAR(255) NOT NULL,
      role VARCHAR(40) NOT NULL DEFAULT 'member',
      status VARCHAR(40) NOT NULL DEFAULT 'active',
      joined_at TIMESTAMP,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(wallet_id, user_id)
    )`;

    await sql`CREATE INDEX IF NOT EXISTS idx_wallet_members_user
      ON wallet_members (user_id, status)`;

    await sql`CREATE TABLE IF NOT EXISTS wallet_invites(
      id SERIAL PRIMARY KEY,
      wallet_id INTEGER NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
      invited_by_user_id VARCHAR(255) NOT NULL,
      invitee_user_id VARCHAR(255),
      invitee_email VARCHAR(255),
      role VARCHAR(40) NOT NULL DEFAULT 'member',
      token VARCHAR(255) NOT NULL UNIQUE,
      status VARCHAR(40) NOT NULL DEFAULT 'pending',
      expires_at TIMESTAMP NOT NULL,
      accepted_at TIMESTAMP,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`;

    await sql`CREATE INDEX IF NOT EXISTS idx_wallet_invites_wallet_status
      ON wallet_invites (wallet_id, status, created_at DESC)`;

    await sql`WITH users AS (
      SELECT DISTINCT user_id
      FROM transactions
      WHERE user_id IS NOT NULL AND user_id <> ''
    )
    INSERT INTO wallets(owner_user_id, name, is_personal)
    SELECT u.user_id, 'Personal Wallet', true
    FROM users u
    ON CONFLICT DO NOTHING`;

    await sql`INSERT INTO wallet_members(wallet_id, user_id, role, status, joined_at)
    SELECT w.id, w.owner_user_id, 'owner', 'active', CURRENT_TIMESTAMP
    FROM wallets w
    ON CONFLICT (wallet_id, user_id)
    DO UPDATE SET role = 'owner', status = 'active', joined_at = CURRENT_TIMESTAMP`;

    await sql`UPDATE transactions t
    SET wallet_id = w.id
    FROM wallets w
    WHERE w.owner_user_id = t.user_id
      AND w.is_personal = true
      AND t.wallet_id IS NULL`;

    await sql`UPDATE transactions
    SET created_by = user_id
    WHERE (created_by IS NULL OR created_by = '')
      AND user_id IS NOT NULL`;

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

    await sql`CREATE TABLE IF NOT EXISTS fixed_deposits(
      id SERIAL PRIMARY KEY,
      user_id VARCHAR(255) NOT NULL,
      bank_name VARCHAR(255) NOT NULL,
      fd_name VARCHAR(255),
      principal DECIMAL(14,2) NOT NULL,
      annual_rate DECIMAL(5,2) NOT NULL,
      start_date DATE NOT NULL,
      tenure_months INTEGER NOT NULL,
      compounding_frequency INTEGER NOT NULL DEFAULT 4,
      payout_type VARCHAR(50) NOT NULL DEFAULT 'cumulative',
      auto_reinvest BOOLEAN NOT NULL DEFAULT false,
      status VARCHAR(50) NOT NULL DEFAULT 'active',
      maturity_date DATE NOT NULL,
      notes TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`;

    await sql`CREATE INDEX IF NOT EXISTS idx_fixed_deposits_user_maturity
      ON fixed_deposits (user_id, maturity_date ASC)`;

    await sql`CREATE INDEX IF NOT EXISTS idx_fixed_deposits_user_status
      ON fixed_deposits (user_id, status)`;

    await sql`CREATE TABLE IF NOT EXISTS fd_rate_offers(
      id SERIAL PRIMARY KEY,
      bank_name VARCHAR(255) NOT NULL,
      tenure_months INTEGER NOT NULL,
      annual_rate DECIMAL(5,2) NOT NULL,
      minimum_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
      source VARCHAR(100) NOT NULL DEFAULT 'manual',
      effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`;

    await sql`CREATE INDEX IF NOT EXISTS idx_fd_rate_offers_tenure_rate
      ON fd_rate_offers (tenure_months, annual_rate DESC)`;

    await sql`CREATE TABLE IF NOT EXISTS fd_maturity_notifications(
      id SERIAL PRIMARY KEY,
      fd_id INTEGER NOT NULL REFERENCES fixed_deposits(id) ON DELETE CASCADE,
      user_id VARCHAR(255) NOT NULL,
      reminder_date DATE NOT NULL,
      days_before INTEGER NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(fd_id, reminder_date, days_before)
    )`;

    await sql`CREATE INDEX IF NOT EXISTS idx_fd_maturity_notifications_user
      ON fd_maturity_notifications (user_id, reminder_date DESC)`;

    await sql`CREATE TABLE IF NOT EXISTS goals(
      id SERIAL PRIMARY KEY,
      user_id VARCHAR(255) NOT NULL,
      name VARCHAR(255) NOT NULL,
      goal_type VARCHAR(100) NOT NULL DEFAULT 'custom',
      target_amount DECIMAL(14,2) NOT NULL,
      saved_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
      target_date DATE,
      notes TEXT,
      status VARCHAR(50) NOT NULL DEFAULT 'active',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`;

    await sql`CREATE INDEX IF NOT EXISTS idx_goals_user_updated
      ON goals (user_id, updated_at DESC)`;

    await sql`CREATE INDEX IF NOT EXISTS idx_goals_user_status
      ON goals (user_id, status)`;

    await sql`CREATE TABLE IF NOT EXISTS bills(
      id SERIAL PRIMARY KEY,
      user_id VARCHAR(255) NOT NULL,
      title VARCHAR(255) NOT NULL,
      amount DECIMAL(12,2) NOT NULL DEFAULT 0,
      category VARCHAR(120) NOT NULL DEFAULT 'general',
      due_date DATE NOT NULL,
      recurrence VARCHAR(30) NOT NULL DEFAULT 'monthly',
      nudge_days INTEGER[] NOT NULL DEFAULT ARRAY[7,3,1,0],
      is_paid BOOLEAN NOT NULL DEFAULT false,
      last_paid_at TIMESTAMP,
      notes TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`;

    await sql`CREATE INDEX IF NOT EXISTS idx_bills_user_due_date
      ON bills (user_id, due_date ASC)`;

    await sql`CREATE INDEX IF NOT EXISTS idx_bills_user_is_paid_due_date
      ON bills (user_id, is_paid, due_date ASC)`;

    await sql`DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE table_name = 'transactions'
          AND constraint_type = 'FOREIGN KEY'
          AND constraint_name = 'fk_transactions_wallet'
      ) THEN
        ALTER TABLE transactions
        ADD CONSTRAINT fk_transactions_wallet
        FOREIGN KEY (wallet_id) REFERENCES wallets(id) ON DELETE SET NULL;
      END IF;
    END $$;`;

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
