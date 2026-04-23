import express from "express";
import {
  acceptWalletInvite,
  createWalletMemberTransfer,
  createWallet,
  createWalletInvite,
  deleteWallet,
  getWalletMemberTransactions,
  getWalletMemberInsights,
  getWalletMembers,
  getWallets,
  removeWalletMember,
} from "../controllers/walletsController.js";

const router = express.Router();

router.get("/", getWallets);
router.post("/", createWallet);
router.delete("/:walletId", deleteWallet);
router.post("/invites/accept", acceptWalletInvite);
router.post("/:walletId/invites", createWalletInvite);
router.get("/:walletId/members", getWalletMembers);
router.delete("/:walletId/members/:memberUserId", removeWalletMember);
router.get(
  "/:walletId/members/:memberUserId/transactions",
  getWalletMemberTransactions,
);
router.post("/:walletId/transfers", createWalletMemberTransfer);
router.get("/:walletId/insights/members", getWalletMemberInsights);

export default router;
