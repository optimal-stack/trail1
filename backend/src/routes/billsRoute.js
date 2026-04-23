import express from "express";
import {
  createBill,
  deleteBill,
  getBillsByUserId,
  getBillsDashboard,
  setBillPaidStatus,
  updateBill,
} from "../controllers/billsController.js";

const router = express.Router();

router.get("/dashboard/:userId", getBillsDashboard);
router.get("/:userId", getBillsByUserId);
router.post("/", createBill);
router.put("/:billId", updateBill);
router.patch("/:billId/pay", setBillPaidStatus);
router.delete("/:billId", deleteBill);

export default router;
