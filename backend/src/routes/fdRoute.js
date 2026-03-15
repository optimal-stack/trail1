import express from "express";
import {
  getFixedDepositDashboard,
  getFixedDeposits,
  getRateComparison,
  getRateOffers,
  getRecommendations,
  postFixedDeposit,
  postRateOffer,
  putFixedDeposit,
  removeFixedDeposit,
} from "../controllers/fdController.js";

const router = express.Router();

router.get("/dashboard/:userId", getFixedDepositDashboard);
router.get("/rates/offers", getRateOffers);
router.post("/rates/offers", postRateOffer);
router.get("/comparison/:userId/:fdId", getRateComparison);
router.get("/recommendations/:userId/:fdId", getRecommendations);
router.get("/:userId", getFixedDeposits);
router.post("/", postFixedDeposit);
router.put("/:id", putFixedDeposit);
router.delete("/:id", removeFixedDeposit);

export default router;
