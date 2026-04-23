import express from "express";
import {
  getFixedDepositDashboard,
  getFixedDeposits,
  getRateOffers,
  postFixedDeposit,
  postRateOffer,
  putFixedDeposit,
  removeFixedDeposit,
} from "../controllers/fdController.js";

const router = express.Router();

router.get("/dashboard/:userId", getFixedDepositDashboard);
router.get("/rates/offers", getRateOffers);
router.post("/rates/offers", postRateOffer);
router.get("/:userId", getFixedDeposits);
router.post("/", postFixedDeposit);
router.put("/:id", putFixedDeposit);
router.delete("/:id", removeFixedDeposit);

export default router;
