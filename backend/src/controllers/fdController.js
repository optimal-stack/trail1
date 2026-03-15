import {
  createFdRateOffer,
  createFixedDeposit,
  deleteFixedDeposit,
  getFdDashboard,
  getFdRateComparison,
  getFdRecommendations,
  listFdRateOffers,
  listFixedDeposits,
  updateFixedDeposit,
} from "../services/fdService.js";

export async function getFixedDeposits(req, res) {
  try {
    const { userId } = req.params;
    const data = await listFixedDeposits(userId);
    res.status(200).json(data);
  } catch (error) {
    console.log("Error getting fixed deposits", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function postFixedDeposit(req, res) {
  try {
    const userId = String(req.body?.user_id || "").trim();
    if (!userId) {
      return res.status(400).json({ message: "user_id is required" });
    }

    const created = await createFixedDeposit(userId, req.body);
    res.status(201).json(created);
  } catch (error) {
    if (
      error?.message?.includes("required") ||
      error?.message?.includes("Valid")
    ) {
      return res.status(400).json({ message: error.message });
    }
    console.log("Error creating fixed deposit", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function putFixedDeposit(req, res) {
  try {
    const { id } = req.params;
    const userId = String(req.body?.user_id || req.query?.user_id || "").trim();

    if (!userId) {
      return res.status(400).json({ message: "user_id is required" });
    }

    const updated = await updateFixedDeposit(userId, id, req.body);
    if (!updated) {
      return res.status(404).json({ message: "Fixed deposit not found" });
    }

    res.status(200).json(updated);
  } catch (error) {
    if (
      error?.message?.includes("required") ||
      error?.message?.includes("Valid")
    ) {
      return res.status(400).json({ message: error.message });
    }
    console.log("Error updating fixed deposit", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function removeFixedDeposit(req, res) {
  try {
    const { id } = req.params;
    const userId = String(req.query?.user_id || req.body?.user_id || "").trim();

    if (!userId) {
      return res.status(400).json({ message: "user_id is required" });
    }

    const removed = await deleteFixedDeposit(userId, id);
    if (!removed) {
      return res.status(404).json({ message: "Fixed deposit not found" });
    }

    res.status(200).json({ message: "Fixed deposit deleted" });
  } catch (error) {
    console.log("Error deleting fixed deposit", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function getFixedDepositDashboard(req, res) {
  try {
    const { userId } = req.params;
    const dashboard = await getFdDashboard(userId);
    res.status(200).json(dashboard);
  } catch (error) {
    console.log("Error getting fixed deposit dashboard", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function getRateOffers(req, res) {
  try {
    const tenureMonths = req.query?.tenure_months
      ? Number(req.query.tenure_months)
      : undefined;
    const isActive = req.query?.all === "true" ? false : true;
    const offers = await listFdRateOffers({ tenureMonths, isActive });
    res.status(200).json(offers);
  } catch (error) {
    console.log("Error getting FD rate offers", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function postRateOffer(req, res) {
  try {
    const created = await createFdRateOffer(req.body);
    res.status(201).json(created);
  } catch (error) {
    if (
      error?.message?.includes("required") ||
      error?.message?.includes("Valid")
    ) {
      return res.status(400).json({ message: error.message });
    }
    console.log("Error creating FD rate offer", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function getRateComparison(req, res) {
  try {
    const { userId, fdId } = req.params;
    const comparison = await getFdRateComparison(userId, fdId);
    if (!comparison) {
      return res.status(404).json({ message: "Fixed deposit not found" });
    }

    res.status(200).json(comparison);
  } catch (error) {
    console.log("Error getting FD rate comparison", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function getRecommendations(req, res) {
  try {
    const { userId, fdId } = req.params;
    const recommendations = await getFdRecommendations(userId, fdId);
    if (!recommendations) {
      return res.status(404).json({ message: "Fixed deposit not found" });
    }

    res.status(200).json(recommendations);
  } catch (error) {
    console.log("Error getting FD recommendations", error);
    res.status(500).json({ message: "Internal server error" });
  }
}
