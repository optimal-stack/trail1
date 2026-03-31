import { useCallback, useState } from "react";
import { API_URL } from "../constants/api";

export const useWallets = (userId) => {
  const [wallets, setWallets] = useState([]);
  const [membersBundle, setMembersBundle] = useState(null);
  const [insights, setInsights] = useState(null);
  const [memberTransactions, setMemberTransactions] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState(null);

  const readErrorMessage = async (response, fallback) => {
    const text = await response.text();
    if (!text) return fallback;
    try {
      const data = JSON.parse(text);
      return data?.message || fallback;
    } catch {
      return text.slice(0, 180) || fallback;
    }
  };

  const fetchWallets = useCallback(async () => {
    if (!userId) return [];

    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(
        `${API_URL}/wallets?user_id=${encodeURIComponent(userId)}`,
      );

      if (!response.ok) {
        throw new Error(
          await readErrorMessage(response, "Failed to fetch wallets"),
        );
      }

      const data = await response.json();
      const safe = Array.isArray(data) ? data : [];
      setWallets(safe);
      return safe;
    } catch (err) {
      setError(err.message || "Failed to fetch wallets");
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  const createWallet = useCallback(
    async (name) => {
      if (!userId) throw new Error("Missing user id");

      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch(`${API_URL}/wallets`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: userId,
            name,
          }),
        });

        if (!response.ok) {
          throw new Error(
            await readErrorMessage(response, "Failed to create wallet"),
          );
        }

        const created = await response.json();
        await fetchWallets();
        return created;
      } catch (err) {
        setError(err.message || "Failed to create wallet");
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [userId, fetchWallets],
  );

  const deleteWallet = useCallback(
    async (walletId) => {
      if (!userId) throw new Error("Missing user id");
      if (!walletId) throw new Error("Missing wallet id");

      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch(
          `${API_URL}/wallets/${walletId}?user_id=${encodeURIComponent(userId)}`,
          { method: "DELETE" },
        );

        if (!response.ok) {
          throw new Error(
            await readErrorMessage(response, "Failed to delete wallet"),
          );
        }

        const deleted = await response.json();
        await fetchWallets();
        return deleted;
      } catch (err) {
        setError(err.message || "Failed to delete wallet");
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [userId, fetchWallets],
  );

  const inviteMember = useCallback(
    async ({ walletId, inviteeEmail, role }) => {
      if (!userId) throw new Error("Missing user id");
      if (!walletId) throw new Error("Missing wallet id");

      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch(`${API_URL}/wallets/${walletId}/invites`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: userId,
            invitee_email: inviteeEmail || null,
            role: role || "member",
          }),
        });

        if (!response.ok) {
          throw new Error(
            await readErrorMessage(response, "Failed to send invite"),
          );
        }

        return response.json();
      } catch (err) {
        setError(err.message || "Failed to send invite");
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [userId],
  );

  const acceptInvite = useCallback(
    async (inviteCode) => {
      if (!userId) throw new Error("Missing user id");
      if (!inviteCode) throw new Error("Missing invite code");

      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch(`${API_URL}/wallets/invites/accept`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: userId,
            invite_code: String(inviteCode).trim().toUpperCase(),
          }),
        });

        if (!response.ok) {
          throw new Error(
            await readErrorMessage(response, "Failed to accept invite"),
          );
        }

        const accepted = await response.json();
        await fetchWallets();
        return accepted;
      } catch (err) {
        setError(err.message || "Failed to accept invite");
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [userId, fetchWallets],
  );

  const fetchWalletMembers = useCallback(
    async (walletId) => {
      if (!userId || !walletId) return null;

      setIsLoading(true);
      setError(null);
      try {
        const response = await fetch(
          `${API_URL}/wallets/${walletId}/members?user_id=${encodeURIComponent(userId)}`,
        );

        if (!response.ok) {
          throw new Error(
            await readErrorMessage(response, "Failed to fetch members"),
          );
        }

        const data = await response.json();
        setMembersBundle(data);
        return data;
      } catch (err) {
        setError(err.message || "Failed to fetch members");
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [userId],
  );

  const removeMember = useCallback(
    async (walletId, memberUserId) => {
      if (!userId) throw new Error("Missing user id");
      if (!walletId || !memberUserId) throw new Error("Missing arguments");

      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch(
          `${API_URL}/wallets/${walletId}/members/${encodeURIComponent(memberUserId)}?user_id=${encodeURIComponent(userId)}`,
          { method: "DELETE" },
        );

        if (!response.ok) {
          throw new Error(
            await readErrorMessage(response, "Failed to remove member"),
          );
        }

        await fetchWalletMembers(walletId);
        return true;
      } catch (err) {
        setError(err.message || "Failed to remove member");
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [userId, fetchWalletMembers],
  );

  const fetchMemberInsights = useCallback(
    async (walletId, period = "month") => {
      if (!userId || !walletId) return null;

      setIsLoading(true);
      setError(null);
      try {
        const response = await fetch(
          `${API_URL}/wallets/${walletId}/insights/members?user_id=${encodeURIComponent(userId)}&period=${encodeURIComponent(period)}`,
        );

        if (!response.ok) {
          throw new Error(
            await readErrorMessage(response, "Failed to fetch member insights"),
          );
        }

        const data = await response.json();
        setInsights(data);
        return data;
      } catch (err) {
        setError(err.message || "Failed to fetch member insights");
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [userId],
  );

  const fetchMemberTransactions = useCallback(
    async (walletId, memberUserId, limit = 60) => {
      if (!userId || !walletId || !memberUserId) return [];

      setIsLoading(true);
      setError(null);
      try {
        const response = await fetch(
          `${API_URL}/wallets/${walletId}/members/${encodeURIComponent(memberUserId)}/transactions?user_id=${encodeURIComponent(userId)}&limit=${encodeURIComponent(limit)}`,
        );

        if (!response.ok) {
          throw new Error(
            await readErrorMessage(
              response,
              "Failed to fetch member transactions",
            ),
          );
        }

        const data = await response.json();
        const items = Array.isArray(data?.items) ? data.items : [];
        setMemberTransactions(items);
        return items;
      } catch (err) {
        setError(err.message || "Failed to fetch member transactions");
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [userId],
  );

  const transferBetweenMembers = useCallback(
    async ({ walletId, receiverUserId, amount, note }) => {
      if (!userId) throw new Error("Missing user id");
      if (!walletId) throw new Error("Missing wallet id");
      if (!receiverUserId) throw new Error("Missing receiver user id");

      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch(
          `${API_URL}/wallets/${walletId}/transfers`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              user_id: userId,
              receiver_user_id: receiverUserId,
              amount: Number(amount),
              note: note || null,
            }),
          },
        );

        if (!response.ok) {
          throw new Error(
            await readErrorMessage(
              response,
              "Failed to transfer between members",
            ),
          );
        }

        return response.json();
      } catch (err) {
        setError(err.message || "Failed to transfer between members");
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [userId],
  );

  return {
    wallets,
    membersBundle,
    insights,
    memberTransactions,
    isLoading,
    isSaving,
    error,
    fetchWallets,
    createWallet,
    deleteWallet,
    inviteMember,
    acceptInvite,
    fetchWalletMembers,
    removeMember,
    fetchMemberInsights,
    fetchMemberTransactions,
    transferBetweenMembers,
  };
};
