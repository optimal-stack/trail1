import { useUser } from "@clerk/clerk-expo";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view";
import { useTheme } from "../../context/ThemeContext";
import { createStyles } from "../../assets/styles/family.styles";
import { useWallets } from "../../hooks/useWallets";
import { useWallet } from "../../context/WalletContext";
import { CustomAlert } from "../../components/CustomAlert";
import { formatCurrencyInr } from "../../lib/localeFormat";
import { useTranslation } from "react-i18next";
import { buildMemberInitialsMap, formatTransferTitle } from "../../lib/transferTitle";

const ROLE_OPTIONS = ["member", "viewer", "admin"];
const PERIODS = ["week", "month", "year", "all"];

function toFriendlyNameFromEmail(email) {
  const safeEmail = String(email || "").trim();
  if (!safeEmail.includes("@")) return "Member";

  const local = safeEmail.split("@")[0] || "";
  const lettersOnly = local.replace(/[^A-Za-z]/g, "");
  const base = lettersOnly || local.replace(/[^A-Za-z0-9]/g, "") || "member";
  const capped = base.charAt(0).toUpperCase() + base.slice(1).toLowerCase();
  return capped.length <= 14 ? capped : `${capped.slice(0, 11)}...`;
}

export default function FamilyWalletScreen() {
  const { user } = useUser();
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { t, i18n } = useTranslation();
  const { selectedWallet, setSelectedWallet } = useWallet();
  const primaryEmail = useMemo(
    () =>
      user?.primaryEmailAddress?.emailAddress ||
      user?.emailAddresses?.[0]?.emailAddress ||
      "",
    [user],
  );

  const [refreshing, setRefreshing] = useState(false);
  const [walletName, setWalletName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("member");
  const [inviteCode, setInviteCode] = useState("");
  const [generatedInviteCode, setGeneratedInviteCode] = useState("");
  const [inviteMode, setInviteMode] = useState("invite");
  const [period, setPeriod] = useState("month");
  const [transferReceiver, setTransferReceiver] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferNote, setTransferNote] = useState("");
  const [selectedMemberHistoryId, setSelectedMemberHistoryId] = useState("");

  const [alertVisible, setAlertVisible] = useState(false);
  const [alertType, setAlertType] = useState("warning");
  const [alertTitle, setAlertTitle] = useState("");
  const [alertMessage, setAlertMessage] = useState("");
  const [deleteWalletConfirmVisible, setDeleteWalletConfirmVisible] =
    useState(false);

  const {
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
  } = useWallets(user?.id);

  const showAlert = (type, title, message) => {
    setAlertType(type);
    setAlertTitle(title);
    setAlertMessage(message);
    setAlertVisible(true);
  };

  const refreshAll = useCallback(async () => {
    const all = await fetchWallets();

    if (!selectedWallet && all.length > 0) {
      await setSelectedWallet(all[0]);
    }

    const activeWalletId = selectedWallet?.id || all?.[0]?.id;
    if (activeWalletId) {
      await Promise.all([
        fetchWalletMembers(activeWalletId),
        fetchMemberInsights(activeWalletId, period),
      ]);
    }
  }, [
    fetchWallets,
    selectedWallet,
    setSelectedWallet,
    fetchWalletMembers,
    fetchMemberInsights,
    period,
  ]);

  useEffect(() => {
    if (!user?.id) return;
    refreshAll().catch(() => {});
  }, [user?.id, refreshAll]);

  useEffect(() => {
    if (!selectedWallet?.id) return;
    fetchWalletMembers(selectedWallet.id).catch(() => {});
    fetchMemberInsights(selectedWallet.id, period).catch(() => {});
  }, [selectedWallet?.id, period, fetchWalletMembers, fetchMemberInsights]);

  useEffect(() => {
    if (!selectedWallet?.id || !selectedMemberHistoryId) return;
    fetchMemberTransactions(selectedWallet.id, selectedMemberHistoryId).catch(
      () => {},
    );
  }, [
    selectedWallet?.id,
    selectedMemberHistoryId,
    fetchMemberTransactions,
  ]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshAll();
    } finally {
      setRefreshing(false);
    }
  }, [refreshAll]);

  const handleCreateWallet = async () => {
    if (!walletName.trim()) {
      showAlert("warning", "Validation", "Wallet name is required.");
      return;
    }

    try {
      const created = await createWallet(walletName.trim());
      await setSelectedWallet(created);
      setWalletName("");
      await refreshAll();
      showAlert("success", "Created", "Family wallet created.");
    } catch (err) {
      showAlert("error", "Error", err.message || "Failed to create wallet.");
    }
  };

  const handleDeleteWallet = async () => {
    if (!selectedWallet?.id) return;

    try {
      const deletingWalletId = Number(selectedWallet.id);
      await deleteWallet(deletingWalletId);

      const remainingWallets = await fetchWallets();
      const nextWallet = Array.isArray(remainingWallets)
        ?
            remainingWallets.find((w) => Number(w.id) !== deletingWalletId) ||
            remainingWallets[0] ||
            null
        : null;

      await setSelectedWallet(nextWallet);
      setDeleteWalletConfirmVisible(false);
      showAlert("success", "Deleted", "Wallet deleted successfully.");
    } catch (err) {
      setDeleteWalletConfirmVisible(false);
      showAlert("error", "Error", err.message || "Failed to delete wallet.");
    }
  };

  const handleInvite = async () => {
    if (!selectedWallet?.id) {
      showAlert("warning", "Select wallet", "Choose a wallet before inviting members.");
      return;
    }
    if (!inviteEmail.trim()) {
      showAlert("warning", "Validation", "Invitee email is required.");
      return;
    }

    try {
      const invite = await inviteMember({
        walletId: selectedWallet.id,
        inviteeEmail: inviteEmail.trim() || null,
        role: inviteRole,
      });

      const nextCode = String(invite?.invite_code || invite?.token || "")
        .trim()
        .toUpperCase();

      await fetchWalletMembers(selectedWallet.id);
      setInviteEmail("");
      setGeneratedInviteCode(nextCode);
      setInviteCode(nextCode);
      showAlert(
        "success",
        "Invite sent",
        nextCode
          ? `Invite code ready: ${nextCode}`
          : "Invite created, but no code was returned.",
      );
    } catch (err) {
      showAlert("error", "Error", err.message || "Failed to invite member.");
    }
  };

  const handleCopyInviteCode = async () => {
    const code = String(generatedInviteCode || "").trim();
    if (!code) {
      showAlert("warning", "No code", "Generate an invite code first.");
      return;
    }

    try {
      await Clipboard.setStringAsync(code);
      showAlert("success", "Copied", `Invite code copied: ${code}`);
    } catch {
      showAlert("error", "Error", "Unable to copy code right now.");
    }
  };

  const handleAcceptInvite = async () => {
    if (!inviteCode.trim()) {
      showAlert("warning", "Validation", "Invite code is required.");
      return;
    }

    try {
      await acceptInvite(inviteCode.trim());
      setInviteCode("");
      await refreshAll();
      showAlert("success", "Joined", "You joined the shared wallet.");
    } catch (err) {
      showAlert("error", "Error", err.message || "Failed to accept invite.");
    }
  };

  const handleRemoveMember = async (memberUserId) => {
    if (!selectedWallet?.id) return;

    try {
      await removeMember(selectedWallet.id, memberUserId);
      await fetchMemberInsights(selectedWallet.id, period);
      showAlert("success", "Updated", "Member removed.");
    } catch (err) {
      showAlert("error", "Error", err.message || "Failed to remove member.");
    }
  };

  const handleSendTransfer = async () => {
    if (!selectedWallet?.id) {
      showAlert("warning", "Select wallet", "Choose a wallet before transfer.");
      return;
    }

    if (!transferReceiver) {
      showAlert("warning", "Validation", "Select receiver member.");
      return;
    }

    const numericAmount = Number(transferAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      showAlert("warning", "Validation", "Enter a valid transfer amount.");
      return;
    }

    try {
      await transferBetweenMembers({
        walletId: selectedWallet.id,
        receiverUserId: transferReceiver,
        amount: numericAmount,
        note: transferNote,
      });

      if (selectedMemberHistoryId) {
        await fetchMemberTransactions(selectedWallet.id, selectedMemberHistoryId);
      }
      await fetchMemberInsights(selectedWallet.id, period);
      setTransferAmount("");
      setTransferNote("");
      showAlert(
        "success",
        "Transfer sent",
        "Recorded as expense for sender and received for receiver.",
      );
    } catch (err) {
      showAlert("error", "Error", err.message || "Failed to send transfer.");
    }
  };

  const members = Array.isArray(membersBundle?.members) ? membersBundle.members : [];
  const memberTotals = Array.isArray(insights?.member_totals)
    ? insights.member_totals
    : [];
  const nonSelfMembers = members.filter(
    (member) => String(member?.user_id || "") !== String(user?.id || ""),
  );

  useEffect(() => {
    if (!nonSelfMembers.length) {
      setTransferReceiver("");
      return;
    }

    const stillExists = nonSelfMembers.some(
      (member) => String(member.user_id) === String(transferReceiver),
    );

    if (!stillExists) {
      setTransferReceiver(String(nonSelfMembers[0].user_id));
    }
  }, [nonSelfMembers, transferReceiver]);

  useEffect(() => {
    if (!members.length) {
      setSelectedMemberHistoryId("");
      return;
    }

    const stillExists = members.some(
      (member) => String(member.user_id) === String(selectedMemberHistoryId),
    );

    if (!stillExists) {
      setSelectedMemberHistoryId(String(members[0].user_id));
    }
  }, [members, selectedMemberHistoryId]);

  const getMemberDisplayName = useCallback(
    (member) => {
      if (String(member?.user_id || "") === String(user?.id || "") && primaryEmail) {
        return toFriendlyNameFromEmail(primaryEmail);
      }

      if (member?.invitee_email) {
        return toFriendlyNameFromEmail(member.invitee_email);
      }

      return "Member";
    },
    [primaryEmail, user?.id],
  );

  const memberInitialsByUserId = useMemo(() => {
    return buildMemberInitialsMap(members, user?.id, primaryEmail);
  }, [members, user?.id, primaryEmail]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Family Wallet</Text>
          <Text style={styles.headerSubtitle}>Shared wallet mode + member insights</Text>
        </View>
        <View style={{ width: 22 }} />
      </View>

      <KeyboardAwareScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        enableOnAndroid
        extraScrollHeight={80}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {isLoading && !refreshing ? <ActivityIndicator size="large" color={colors.primary} /> : null}

        <View style={styles.card}>
          <Text style={styles.title}>Wallets</Text>
          {wallets.length === 0 ? <Text style={styles.emptyText}>No wallets found.</Text> : null}
          {wallets.map((wallet) => {
            const active = Number(selectedWallet?.id) === Number(wallet.id);
            return (
              <TouchableOpacity
                key={wallet.id}
                style={[styles.walletPill, active && styles.walletPillActive]}
                onPress={() => setSelectedWallet(wallet)}
              >
                <Text style={styles.walletName}>{wallet.name}</Text>
                <Text style={styles.walletMeta}>
                  role: {wallet.member_role} • members: {wallet.active_member_count}
                </Text>
              </TouchableOpacity>
            );
          })}

          <TextInput
            style={styles.input}
            placeholder="New family wallet name"
            placeholderTextColor={colors.textLight}
            value={walletName}
            onChangeText={setWalletName}
          />
          <TouchableOpacity
            style={[styles.buttonPrimary, isSaving && { opacity: 0.75 }]}
            onPress={handleCreateWallet}
            disabled={isSaving}
          >
            <Ionicons name="people-outline" size={16} color={colors.white} />
            <Text style={styles.buttonPrimaryText}>Create family wallet</Text>
          </TouchableOpacity>

          {selectedWallet?.member_role === "owner" && !selectedWallet?.is_personal ? (
            <TouchableOpacity
              style={[styles.deleteWalletButton, isSaving && { opacity: 0.75 }]}
              onPress={() => setDeleteWalletConfirmVisible(true)}
              disabled={isSaving}
            >
              <Ionicons name="trash-outline" size={16} color={colors.expense} />
              <Text style={styles.deleteWalletButtonText}>Delete selected wallet</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.title}>Invite and join</Text>
          <View style={styles.modeSwitchRow}>
            <TouchableOpacity
              style={[
                styles.modeSwitchButton,
                inviteMode === "invite" && styles.modeSwitchButtonActive,
              ]}
              onPress={() => setInviteMode("invite")}
            >
              <Ionicons
                name="mail-outline"
                size={16}
                color={inviteMode === "invite" ? colors.white : colors.text}
              />
              <Text
                style={[
                  styles.modeSwitchButtonText,
                  inviteMode === "invite" && styles.modeSwitchButtonTextActive,
                ]}
              >
                Invite
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.modeSwitchButton,
                inviteMode === "join" && styles.modeSwitchButtonActive,
              ]}
              onPress={() => setInviteMode("join")}
            >
              <Ionicons
                name="key-outline"
                size={16}
                color={inviteMode === "join" ? colors.white : colors.text}
              />
              <Text
                style={[
                  styles.modeSwitchButtonText,
                  inviteMode === "join" && styles.modeSwitchButtonTextActive,
                ]}
              >
                Join
              </Text>
            </TouchableOpacity>
          </View>

          {inviteMode === "invite" ? (
            <>
              <TextInput
                style={styles.input}
                placeholder="Invite member email"
                placeholderTextColor={colors.textLight}
                value={inviteEmail}
                onChangeText={setInviteEmail}
                autoCapitalize="none"
                keyboardType="email-address"
              />

              <View style={styles.row}>
                {ROLE_OPTIONS.map((role) => {
                  const active = inviteRole === role;
                  return (
                    <TouchableOpacity
                      key={role}
                      style={[
                        styles.buttonSecondary,
                        active && { borderColor: colors.primary, backgroundColor: `${colors.primary}10` },
                      ]}
                      onPress={() => setInviteRole(role)}
                    >
                      <Text style={styles.buttonSecondaryText}>{role}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                style={[styles.buttonPrimary, isSaving && { opacity: 0.75 }]}
                onPress={handleInvite}
                disabled={isSaving}
              >
                <Ionicons name="mail-outline" size={16} color={colors.white} />
                <Text style={styles.buttonPrimaryText}>Send invite</Text>
              </TouchableOpacity>

              <View style={styles.codeRow}>
                <TextInput
                  style={[styles.input, styles.codeInput]}
                  placeholder="Generated invite code"
                  placeholderTextColor={colors.textLight}
                  value={generatedInviteCode}
                  editable={false}
                  selectTextOnFocus
                />
                <Pressable
                  style={[styles.buttonSecondary, styles.copyButton]}
                  onPress={handleCopyInviteCode}
                >
                  <Ionicons name="copy-outline" size={16} color={colors.text} />
                  <Text style={styles.buttonSecondaryText}>Copy</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <TextInput
                style={styles.input}
                placeholder="Accept invite code"
                placeholderTextColor={colors.textLight}
                value={inviteCode}
                onChangeText={(value) =>
                  setInviteCode(String(value || "").replace(/\s+/g, "").toUpperCase())
                }
                autoCapitalize="characters"
              />
              <TouchableOpacity
                style={[styles.buttonSecondary, isSaving && { opacity: 0.75 }]}
                onPress={handleAcceptInvite}
                disabled={isSaving}
              >
                <Ionicons name="key-outline" size={16} color={colors.text} />
                <Text style={styles.buttonSecondaryText}>Accept invite</Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.title}>Members</Text>
          {members.length === 0 ? (
            <Text style={styles.emptyText}>No members to show.</Text>
          ) : (
            members.map((member) => (
              <View key={`${member.user_id}-${member.role}`} style={styles.memberRow}>
                <View style={styles.memberInfoWrap}>
                  <Text style={styles.memberUser}>{getMemberDisplayName(member)}</Text>
                  <Text style={styles.memberSubText} numberOfLines={1}>
                    {member?.invitee_email || "Invited member"}
                  </Text>
                </View>
                <Text style={styles.memberRole}>{member.role}</Text>
                {member.role !== "owner" ? (
                  <TouchableOpacity
                    style={styles.buttonSecondary}
                    onPress={() => handleRemoveMember(member.user_id)}
                  >
                    <Text style={styles.buttonSecondaryText}>Remove</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ))
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.title}>Transfer between members</Text>
          {nonSelfMembers.length === 0 ? (
            <Text style={styles.emptyText}>Add at least one more member to transfer.</Text>
          ) : (
            <>
              <Text style={styles.fieldLabel}>Select receiver</Text>
              <View style={styles.wrapRow}>
                {nonSelfMembers.map((member) => {
                  const isActive = String(member.user_id) === String(transferReceiver);
                  return (
                    <TouchableOpacity
                      key={`receiver-${member.user_id}`}
                      style={[
                        styles.buttonSecondary,
                        isActive && styles.memberChoiceActive,
                      ]}
                      onPress={() => setTransferReceiver(String(member.user_id))}
                    >
                      <Text style={styles.buttonSecondaryText}>{getMemberDisplayName(member)}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TextInput
                style={styles.input}
                placeholder="Amount"
                placeholderTextColor={colors.textLight}
                value={transferAmount}
                onChangeText={setTransferAmount}
                keyboardType="decimal-pad"
              />
              <TextInput
                style={styles.input}
                placeholder="Note (optional)"
                placeholderTextColor={colors.textLight}
                value={transferNote}
                onChangeText={setTransferNote}
              />

              <TouchableOpacity
                style={[styles.buttonPrimary, isSaving && { opacity: 0.75 }]}
                onPress={handleSendTransfer}
                disabled={isSaving}
              >
                <Ionicons name="swap-horizontal-outline" size={16} color={colors.white} />
                <Text style={styles.buttonPrimaryText}>Send transfer</Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.title}>Member transaction history</Text>
          {members.length === 0 ? (
            <Text style={styles.emptyText}>No members available.</Text>
          ) : (
            <>
              <View style={styles.wrapRow}>
                {members.map((member) => {
                  const isActive =
                    String(member.user_id) === String(selectedMemberHistoryId);
                  return (
                    <TouchableOpacity
                      key={`history-${member.user_id}`}
                      style={[
                        styles.buttonSecondary,
                        isActive && styles.memberChoiceActive,
                      ]}
                      onPress={() => setSelectedMemberHistoryId(String(member.user_id))}
                    >
                      <Text style={styles.buttonSecondaryText}>{getMemberDisplayName(member)}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {memberTransactions.length === 0 ? (
                <Text style={styles.emptyText}>No transactions found for selected member.</Text>
              ) : (
                memberTransactions.map((txn) => {
                  const amount = Number(txn.amount) || 0;
                  const isIncome = amount > 0;
                  const displayTitle = formatTransferTitle(
                    txn.title,
                    memberInitialsByUserId,
                  );
                  return (
                    <View key={`m-txn-${txn.id}`} style={styles.txnRow}>
                      <View style={styles.txnMain}>
                        <Text style={styles.txnTitle}>{displayTitle}</Text>
                        <Text style={styles.txnSub}>
                          {txn.category || "General"} • {txn.flow_type || (isIncome ? "received" : "expense")}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.txnAmount,
                          { color: isIncome ? colors.income : colors.expense },
                        ]}
                      >
                        {isIncome ? "+" : "-"}
                        {formatCurrencyInr(Math.abs(amount), i18n.language)}
                      </Text>
                    </View>
                  );
                })
              )}
            </>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.title}>Member insights</Text>
          <View style={styles.row}>
            {PERIODS.map((item) => {
              const active = period === item;
              return (
                <TouchableOpacity
                  key={item}
                  style={[
                    styles.buttonSecondary,
                    active && { borderColor: colors.primary, backgroundColor: `${colors.primary}10` },
                  ]}
                  onPress={() => setPeriod(item)}
                >
                  <Text style={styles.buttonSecondaryText}>{item}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {memberTotals.length === 0 ? (
            <Text style={styles.emptyText}>No member insights available yet.</Text>
          ) : (
            memberTotals.map((item) => (
              <View key={item.member_user_id} style={styles.insightRow}>
                <Text style={styles.insightUser}>{item.member_user_id}</Text>
                <Text style={styles.insightMeta}>
                  income: {formatCurrencyInr(Number(item.total_income) || 0, i18n.language)}
                </Text>
                <Text style={styles.insightMeta}>
                  expenses: {formatCurrencyInr(Number(item.total_expenses) || 0, i18n.language)}
                </Text>
                <Text style={styles.insightMeta}>
                  net: {formatCurrencyInr(Number(item.net_contribution) || 0, i18n.language)}
                </Text>
                <Text style={styles.insightMeta}>
                  transactions: {Number(item.transaction_count) || 0}
                </Text>
              </View>
            ))
          )}
        </View>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}
      </KeyboardAwareScrollView>

      <CustomAlert
        visible={alertVisible}
        type={alertType}
        title={alertTitle}
        message={alertMessage}
        primaryLabel={t("ok", { defaultValue: "OK" })}
        onPrimary={() => setAlertVisible(false)}
      />

      <CustomAlert
        visible={deleteWalletConfirmVisible}
        type="error"
        title="Delete wallet"
        message="Only owner can delete this wallet. This action is permanent."
        primaryLabel="Delete"
        secondaryLabel={t("cancel", { defaultValue: "Cancel" })}
        onPrimary={handleDeleteWallet}
        onSecondary={() => setDeleteWalletConfirmVisible(false)}
      />
    </View>
  );
}
