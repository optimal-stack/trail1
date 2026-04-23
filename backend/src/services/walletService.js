import crypto from "crypto";
import { sql } from "../config/db.js";

const VALID_ROLES = new Set(["owner", "admin", "member", "viewer"]);

export function normalizeRole(value, fallback = "member") {
  const role = String(value || fallback)
    .trim()
    .toLowerCase();
  return VALID_ROLES.has(role) ? role : fallback;
}

export async function ensurePersonalWallet(userId) {
  const safeUserId = String(userId || "").trim();
  if (!safeUserId) {
    throw new Error("user_id is required");
  }

  const existing = await sql`
    SELECT *
    FROM wallets
    WHERE owner_user_id = ${safeUserId}
      AND is_personal = true
    LIMIT 1
  `;

  if (existing.length > 0) {
    const wallet = existing[0];

    await sql`
      INSERT INTO wallet_members(wallet_id, user_id, role, status)
      VALUES (${wallet.id}, ${safeUserId}, 'owner', 'active')
      ON CONFLICT (wallet_id, user_id) DO UPDATE
      SET role = 'owner', status = 'active', joined_at = CURRENT_TIMESTAMP
    `;

    return wallet;
  }

  const created = await sql`
    INSERT INTO wallets(owner_user_id, name, is_personal, updated_at)
    VALUES (${safeUserId}, 'Personal Wallet', true, CURRENT_TIMESTAMP)
    RETURNING *
  `;

  const wallet = created[0];

  await sql`
    INSERT INTO wallet_members(wallet_id, user_id, role, status)
    VALUES (${wallet.id}, ${safeUserId}, 'owner', 'active')
    ON CONFLICT (wallet_id, user_id) DO NOTHING
  `;

  return wallet;
}

export async function getWalletIfMember(userId, walletId) {
  const safeUserId = String(userId || "").trim();
  const safeWalletId = Number(walletId);

  if (!safeUserId) {
    throw new Error("user_id is required");
  }
  if (!Number.isInteger(safeWalletId) || safeWalletId <= 0) {
    throw new Error("wallet_id must be a valid integer");
  }

  const rows = await sql`
    SELECT
      w.*,
      wm.role AS member_role,
      wm.status AS member_status
    FROM wallets w
    JOIN wallet_members wm ON wm.wallet_id = w.id
    WHERE w.id = ${safeWalletId}
      AND wm.user_id = ${safeUserId}
      AND wm.status = 'active'
    LIMIT 1
  `;

  if (rows.length === 0) return null;
  return rows[0];
}

export async function listWalletsForUser(userId) {
  const safeUserId = String(userId || "").trim();
  if (!safeUserId) {
    throw new Error("user_id is required");
  }

  await ensurePersonalWallet(safeUserId);

  const wallets = await sql`
    SELECT
      w.*,
      wm.role AS member_role,
      wm.status AS member_status,
      (
        SELECT COUNT(*)
        FROM wallet_members wmc
        WHERE wmc.wallet_id = w.id AND wmc.status = 'active'
      ) AS active_member_count
    FROM wallets w
    JOIN wallet_members wm ON wm.wallet_id = w.id
    WHERE wm.user_id = ${safeUserId}
      AND wm.status = 'active'
    ORDER BY w.is_personal DESC, w.updated_at DESC, w.id DESC
  `;

  return wallets;
}

export function generateInviteToken() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i += 1) {
    code += alphabet[crypto.randomInt(0, alphabet.length)];
  }
  return code;
}
