import { sql } from "../config/db.js";
import {
  ensurePersonalWallet,
  generateInviteToken,
  getWalletIfMember,
  listWalletsForUser,
  normalizeRole,
} from "../services/walletService.js";

function readWindowByPeriod(periodRaw) {
  const period = String(periodRaw || "month")
    .trim()
    .toLowerCase();
  if (period === "week") return { period, interval: "7 days" };
  if (period === "year") return { period, interval: "365 days" };
  if (period === "all") return { period, interval: null };
  return { period: "month", interval: "30 days" };
}

function canManageMembers(role) {
  return role === "owner" || role === "admin";
}

function toPositiveAmount(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function sanitizeText(value, maxLen = 140) {
  const text = String(value || "").trim();
  if (!text) return null;
  return text.slice(0, maxLen);
}

function toInitialsFromEmail(email, fallbackUserId) {
  const safeEmail = String(email || "").trim();
  if (!safeEmail || !safeEmail.includes("@")) {
    return String(fallbackUserId || "").slice(0, 8) || "Member";
  }

  const localPart = safeEmail.split("@")[0] || "";
  const chunks = localPart
    .split(/[^A-Za-z0-9]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (chunks.length >= 2) {
    return `${chunks[0][0]}${chunks[1][0]}`.toUpperCase();
  }

  const compact = localPart.replace(/[^A-Za-z0-9]/g, "");
  if (!compact) {
    return String(fallbackUserId || "").slice(0, 8) || "Member";
  }

  return compact.slice(0, 2).toUpperCase();
}

export async function getWallets(req, res) {
  try {
    const userId = String(req.query?.user_id || "").trim();
    if (!userId) {
      return res
        .status(400)
        .json({ message: "user_id query param is required" });
    }

    const wallets = await listWalletsForUser(userId);
    return res.status(200).json(wallets);
  } catch (error) {
    console.log("Error getting wallets", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function createWallet(req, res) {
  try {
    const userId = String(req.body?.user_id || "").trim();
    const name = String(req.body?.name || "").trim();

    if (!userId) {
      return res.status(400).json({ message: "user_id is required" });
    }

    if (!name) {
      return res.status(400).json({ message: "name is required" });
    }

    await ensurePersonalWallet(userId);

    const created = await sql`
      INSERT INTO wallets(owner_user_id, name, is_personal, updated_at)
      VALUES (${userId}, ${name.slice(0, 120)}, false, CURRENT_TIMESTAMP)
      RETURNING *
    `;

    const wallet = created[0];

    await sql`
      INSERT INTO wallet_members(wallet_id, user_id, role, status)
      VALUES (${wallet.id}, ${userId}, 'owner', 'active')
      ON CONFLICT (wallet_id, user_id) DO NOTHING
    `;

    return res.status(201).json(wallet);
  } catch (error) {
    console.log("Error creating wallet", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function deleteWallet(req, res) {
  try {
    const { walletId } = req.params;
    const userId = String(req.query?.user_id || "").trim();

    if (!userId) {
      return res
        .status(400)
        .json({ message: "user_id query param is required" });
    }

    const wallet = await getWalletIfMember(userId, walletId);
    if (!wallet) {
      return res.status(404).json({ message: "Wallet not found" });
    }

    if (wallet.member_role !== "owner") {
      return res.status(403).json({ message: "Only owner can delete wallet" });
    }

    if (wallet.is_personal) {
      return res
        .status(400)
        .json({ message: "Personal wallet cannot be deleted" });
    }

    const removed = await sql`
      DELETE FROM wallets
      WHERE id = ${wallet.id}
      RETURNING id, name
    `;

    if (removed.length === 0) {
      return res.status(404).json({ message: "Wallet not found" });
    }

    return res.status(200).json({
      success: true,
      deleted_wallet_id: removed[0].id,
      deleted_wallet_name: removed[0].name,
    });
  } catch (error) {
    console.log("Error deleting wallet", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function createWalletInvite(req, res) {
  try {
    const { walletId } = req.params;
    const userId = String(req.body?.user_id || "").trim();
    const inviteeEmail = String(req.body?.invitee_email || "").trim();
    const role = normalizeRole(req.body?.role, "member");

    if (!userId) {
      return res.status(400).json({ message: "user_id is required" });
    }

    const wallet = await getWalletIfMember(userId, walletId);
    if (!wallet) {
      return res.status(404).json({ message: "Wallet not found" });
    }

    if (!canManageMembers(wallet.member_role)) {
      return res
        .status(403)
        .json({ message: "Only owner/admin can invite members" });
    }

    if (!inviteeEmail) {
      return res.status(400).json({
        message: "invitee_email is required",
      });
    }

    for (let attempt = 0; attempt < 6; attempt += 1) {
      const inviteCode = generateInviteToken();
      try {
        const created = await sql`
          INSERT INTO wallet_invites(
            wallet_id,
            invited_by_user_id,
            invitee_user_id,
            invitee_email,
            role,
            token,
            status,
            expires_at
          )
          VALUES (
            ${wallet.id},
            ${userId},
            ${null},
            ${inviteeEmail},
            ${role},
            ${inviteCode},
            'pending',
            CURRENT_TIMESTAMP + INTERVAL '7 days'
          )
          RETURNING *
        `;

        return res.status(201).json({
          ...created[0],
          invite_code: created[0].token,
        });
      } catch (error) {
        if (error?.code === "23505") {
          continue;
        }
        throw error;
      }
    }

    return res
      .status(500)
      .json({ message: "Failed to generate invite code. Try again." });
  } catch (error) {
    console.log("Error creating wallet invite", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function acceptWalletInvite(req, res) {
  try {
    const userId = String(req.body?.user_id || "").trim();
    const inviteCode = String(req.body?.invite_code || req.body?.token || "")
      .trim()
      .toUpperCase();

    if (!userId || !inviteCode) {
      return res
        .status(400)
        .json({ message: "user_id and invite_code are required" });
    }

    const inviteRows = await sql`
      SELECT wi.*, w.name AS wallet_name
      FROM wallet_invites wi
      JOIN wallets w ON w.id = wi.wallet_id
      WHERE UPPER(wi.token) = ${inviteCode}
      LIMIT 1
    `;

    if (inviteRows.length === 0) {
      return res.status(404).json({ message: "Invite not found" });
    }

    const invite = inviteRows[0];

    if (invite.status !== "pending") {
      return res.status(400).json({ message: "Invite is no longer pending" });
    }

    if (new Date(invite.expires_at).getTime() < Date.now()) {
      return res.status(400).json({ message: "Invite has expired" });
    }

    if (invite.invitee_user_id && String(invite.invitee_user_id) !== userId) {
      return res
        .status(403)
        .json({ message: "This invite is not assigned to this user" });
    }

    await sql`
      INSERT INTO wallet_members(wallet_id, user_id, role, status)
      VALUES (${invite.wallet_id}, ${userId}, ${invite.role}, 'active')
      ON CONFLICT (wallet_id, user_id) DO UPDATE
      SET role = EXCLUDED.role, status = 'active', joined_at = CURRENT_TIMESTAMP
    `;

    await sql`
      UPDATE wallet_invites
      SET status = 'accepted', accepted_at = CURRENT_TIMESTAMP, invitee_user_id = ${userId}
      WHERE id = ${invite.id}
    `;

    return res.status(200).json({
      success: true,
      wallet_id: invite.wallet_id,
      wallet_name: invite.wallet_name,
      role: invite.role,
    });
  } catch (error) {
    console.log("Error accepting wallet invite", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function getWalletMembers(req, res) {
  try {
    const { walletId } = req.params;
    const userId = String(req.query?.user_id || "").trim();

    if (!userId) {
      return res
        .status(400)
        .json({ message: "user_id query param is required" });
    }

    const wallet = await getWalletIfMember(userId, walletId);
    if (!wallet) {
      return res.status(404).json({ message: "Wallet not found" });
    }

    const members = await sql`
      SELECT
        wm.user_id,
        wm.role,
        wm.status,
        wm.joined_at,
        wm.created_at,
        accepted_invite.invitee_email
      FROM wallet_members wm
      LEFT JOIN LATERAL (
        SELECT wi.invitee_email
        FROM wallet_invites wi
        WHERE wi.wallet_id = wm.wallet_id
          AND wi.invitee_user_id = wm.user_id
          AND wi.status = 'accepted'
          AND wi.invitee_email IS NOT NULL
          AND wi.invitee_email <> ''
        ORDER BY wi.accepted_at DESC NULLS LAST, wi.created_at DESC
        LIMIT 1
      ) accepted_invite ON true
      WHERE wm.wallet_id = ${wallet.id}
      ORDER BY
        CASE wm.role
          WHEN 'owner' THEN 1
          WHEN 'admin' THEN 2
          WHEN 'member' THEN 3
          ELSE 4
        END,
        wm.joined_at ASC
    `;

    const invites = await sql`
      SELECT id, invitee_user_id, invitee_email, role, token AS invite_code, status, expires_at, created_at
      FROM wallet_invites
      WHERE wallet_id = ${wallet.id}
        AND status = 'pending'
      ORDER BY created_at DESC
    `;

    return res.status(200).json({
      wallet: {
        id: wallet.id,
        name: wallet.name,
        member_role: wallet.member_role,
      },
      members,
      pending_invites: invites,
    });
  } catch (error) {
    console.log("Error getting wallet members", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function removeWalletMember(req, res) {
  try {
    const { walletId, memberUserId } = req.params;
    const userId = String(req.query?.user_id || "").trim();

    if (!userId) {
      return res
        .status(400)
        .json({ message: "user_id query param is required" });
    }

    const wallet = await getWalletIfMember(userId, walletId);
    if (!wallet) {
      return res.status(404).json({ message: "Wallet not found" });
    }

    if (!canManageMembers(wallet.member_role)) {
      return res
        .status(403)
        .json({ message: "Only owner/admin can remove members" });
    }

    if (String(memberUserId) === String(wallet.owner_user_id)) {
      return res.status(400).json({ message: "Cannot remove wallet owner" });
    }

    const removed = await sql`
      DELETE FROM wallet_members
      WHERE wallet_id = ${wallet.id}
        AND user_id = ${String(memberUserId)}
      RETURNING user_id
    `;

    if (removed.length === 0) {
      return res.status(404).json({ message: "Member not found" });
    }

    return res
      .status(200)
      .json({ success: true, removed_user_id: removed[0].user_id });
  } catch (error) {
    console.log("Error removing wallet member", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function getWalletMemberInsights(req, res) {
  try {
    const { walletId } = req.params;
    const userId = String(req.query?.user_id || "").trim();
    const { period, interval } = readWindowByPeriod(req.query?.period);

    if (!userId) {
      return res
        .status(400)
        .json({ message: "user_id query param is required" });
    }

    const wallet = await getWalletIfMember(userId, walletId);
    if (!wallet) {
      return res.status(404).json({ message: "Wallet not found" });
    }

    const scoped = interval
      ? await sql`
          SELECT
            t.created_by AS member_user_id,
            COUNT(*) AS transaction_count,
            COALESCE(SUM(CASE WHEN t.amount > 0 THEN t.amount ELSE 0 END), 0) AS total_income,
            COALESCE(SUM(CASE WHEN t.amount < 0 THEN ABS(t.amount) ELSE 0 END), 0) AS total_expenses,
            COALESCE(SUM(t.amount), 0) AS net_contribution
          FROM transactions t
          WHERE t.wallet_id = ${wallet.id}
            AND t.created_at >= CURRENT_DATE - ${interval}::interval
          GROUP BY t.created_by
          ORDER BY total_expenses DESC
        `
      : await sql`
          SELECT
            t.created_by AS member_user_id,
            COUNT(*) AS transaction_count,
            COALESCE(SUM(CASE WHEN t.amount > 0 THEN t.amount ELSE 0 END), 0) AS total_income,
            COALESCE(SUM(CASE WHEN t.amount < 0 THEN ABS(t.amount) ELSE 0 END), 0) AS total_expenses,
            COALESCE(SUM(t.amount), 0) AS net_contribution
          FROM transactions t
          WHERE t.wallet_id = ${wallet.id}
          GROUP BY t.created_by
          ORDER BY total_expenses DESC
        `;

    const categorySplit = interval
      ? await sql`
          SELECT
            t.created_by AS member_user_id,
            t.category,
            COUNT(*) AS transaction_count,
            COALESCE(SUM(CASE WHEN t.amount < 0 THEN ABS(t.amount) ELSE 0 END), 0) AS category_expense,
            COALESCE(SUM(CASE WHEN t.amount > 0 THEN t.amount ELSE 0 END), 0) AS category_income
          FROM transactions t
          WHERE t.wallet_id = ${wallet.id}
            AND t.created_at >= CURRENT_DATE - ${interval}::interval
          GROUP BY t.created_by, t.category
          ORDER BY t.created_by, category_expense DESC
        `
      : await sql`
          SELECT
            t.created_by AS member_user_id,
            t.category,
            COUNT(*) AS transaction_count,
            COALESCE(SUM(CASE WHEN t.amount < 0 THEN ABS(t.amount) ELSE 0 END), 0) AS category_expense,
            COALESCE(SUM(CASE WHEN t.amount > 0 THEN t.amount ELSE 0 END), 0) AS category_income
          FROM transactions t
          WHERE t.wallet_id = ${wallet.id}
          GROUP BY t.created_by, t.category
          ORDER BY t.created_by, category_expense DESC
        `;

    return res.status(200).json({
      wallet: {
        id: wallet.id,
        name: wallet.name,
        member_role: wallet.member_role,
      },
      period,
      member_totals: scoped,
      member_category_split: categorySplit,
    });
  } catch (error) {
    console.log("Error getting wallet member insights", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function getWalletMemberTransactions(req, res) {
  try {
    const { walletId, memberUserId } = req.params;
    const userId = String(req.query?.user_id || "").trim();
    const limitParam = Number.parseInt(req.query?.limit, 10);
    const limit = Number.isFinite(limitParam)
      ? Math.min(Math.max(limitParam, 1), 300)
      : 80;

    if (!userId) {
      return res
        .status(400)
        .json({ message: "user_id query param is required" });
    }

    const wallet = await getWalletIfMember(userId, walletId);
    if (!wallet) {
      return res.status(404).json({ message: "Wallet not found" });
    }

    const memberRows = await sql`
      SELECT user_id, role, status
      FROM wallet_members
      WHERE wallet_id = ${wallet.id}
        AND user_id = ${String(memberUserId)}
      LIMIT 1
    `;

    if (memberRows.length === 0 || memberRows[0].status !== "active") {
      return res.status(404).json({ message: "Member not found" });
    }

    const transactions = await sql`
      SELECT
        t.*,
        CASE
          WHEN t.amount < 0 THEN 'expense'
          WHEN t.amount > 0 THEN 'received'
          ELSE 'neutral'
        END AS flow_type
      FROM transactions t
      WHERE t.wallet_id = ${wallet.id}
        AND t.created_by = ${String(memberUserId)}
      ORDER BY COALESCE(t.occurred_at, t.created_at) DESC, t.id DESC
      LIMIT ${limit}
    `;

    return res.status(200).json({
      wallet: {
        id: wallet.id,
        name: wallet.name,
      },
      member_user_id: String(memberUserId),
      items: transactions,
    });
  } catch (error) {
    console.log("Error getting wallet member transactions", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function createWalletMemberTransfer(req, res) {
  try {
    const { walletId } = req.params;
    const userId = String(req.body?.user_id || "").trim();
    const receiverUserId = String(req.body?.receiver_user_id || "").trim();
    const amount = toPositiveAmount(req.body?.amount);
    const note = sanitizeText(req.body?.note || req.body?.notes, 280);

    if (!userId) {
      return res.status(400).json({ message: "user_id is required" });
    }

    if (!receiverUserId) {
      return res.status(400).json({ message: "receiver_user_id is required" });
    }

    if (String(receiverUserId) === userId) {
      return res
        .status(400)
        .json({ message: "You cannot transfer to yourself" });
    }

    if (!amount) {
      return res
        .status(400)
        .json({ message: "amount must be a positive number" });
    }

    const wallet = await getWalletIfMember(userId, walletId);
    if (!wallet) {
      return res.status(404).json({ message: "Wallet not found" });
    }

    const receiverRows = await sql`
      SELECT user_id, status
      FROM wallet_members
      WHERE wallet_id = ${wallet.id}
        AND user_id = ${receiverUserId}
      LIMIT 1
    `;

    if (receiverRows.length === 0 || receiverRows[0].status !== "active") {
      return res
        .status(404)
        .json({ message: "Receiver is not an active wallet member" });
    }

    const memberEmailRows = await sql`
      SELECT
        wi.invitee_user_id AS user_id,
        wi.invitee_email,
        wi.accepted_at,
        wi.created_at
      FROM wallet_invites wi
      WHERE wi.wallet_id = ${wallet.id}
        AND wi.status = 'accepted'
        AND wi.invitee_user_id IS NOT NULL
        AND wi.invitee_email IS NOT NULL
        AND wi.invitee_email <> ''
        AND (
          wi.invitee_user_id = ${userId}
          OR wi.invitee_user_id = ${receiverUserId}
        )
      ORDER BY wi.accepted_at DESC NULLS LAST, wi.created_at DESC
    `;

    const emailByUserId = new Map();
    for (const row of memberEmailRows) {
      const key = String(row.user_id || "");
      if (!key || emailByUserId.has(key)) continue;
      emailByUserId.set(key, String(row.invitee_email || "").trim());
    }

    const receiverInitials = toInitialsFromEmail(
      emailByUserId.get(receiverUserId),
      receiverUserId,
    );
    const senderInitials = toInitialsFromEmail(
      emailByUserId.get(userId),
      userId,
    );

    const transferRef = `wtx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const senderTitle = `Transfer to ${receiverInitials}`;
    const receiverTitle = `Transfer from ${senderInitials}`;
    const senderNotes = note || `Internal wallet transfer to ${receiverUserId}`;
    const receiverNotes = note || `Internal wallet transfer from ${userId}`;

    const created = await sql`
      INSERT INTO transactions(
        user_id,
        wallet_id,
        created_by,
        title,
        amount,
        category,
        festival,
        source,
        external_ref,
        merchant,
        notes,
        occurred_at
      )
      VALUES
        (
          ${userId},
          ${wallet.id},
          ${userId},
          ${senderTitle},
          ${-amount},
          'Transfer',
          ${null},
          'api',
          ${`${transferRef}-out`},
          ${null},
          ${senderNotes},
          CURRENT_TIMESTAMP
        ),
        (
          ${receiverUserId},
          ${wallet.id},
          ${receiverUserId},
          ${receiverTitle},
          ${amount},
          'Transfer',
          ${null},
          'api',
          ${`${transferRef}-in`},
          ${null},
          ${receiverNotes},
          CURRENT_TIMESTAMP
        )
      RETURNING *
    `;

    const senderTransaction = created.find((row) => row.created_by === userId);
    const receiverTransaction = created.find(
      (row) => row.created_by === receiverUserId,
    );

    return res.status(201).json({
      success: true,
      wallet_id: wallet.id,
      transfer_ref: transferRef,
      sender_transaction: senderTransaction || null,
      receiver_transaction: receiverTransaction || null,
    });
  } catch (error) {
    console.log("Error creating wallet member transfer", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}
