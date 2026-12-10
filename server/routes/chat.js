import { Router } from "express";
import Message from "../models/Message.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (_req, res) => {
  try {
    const messages = await Message.find()
      .sort({ createdAt: -1 })
      .limit(50)
      .populate("user", "name role color");
    return res.json(messages.reverse());
  } catch {
    return res.status(500).json({ message: "Failed to load chat messages" });
  }
});

export default router;
