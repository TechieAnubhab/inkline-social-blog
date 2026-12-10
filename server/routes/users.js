import { Router } from "express";
import mongoose from "mongoose";
import User from "../models/User.js";
import Post from "../models/Post.js";
import { escapeRegex, requireAdmin, requireAuth } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (req, res) => {
  try {
    const query = String(req.query.q || "").trim();
    const filter = { blocked: { $ne: true } };

    if (query) {
      const regex = new RegExp(escapeRegex(query), "i");
      filter.$or = [{ name: regex }, { email: regex }, { bio: regex }, { role: regex }];
    }

    const users = await User.find(filter).select("-password").sort({ createdAt: -1 });
    return res.json(users);
  } catch {
    return res.status(500).json({ message: "Failed to load people" });
  }
});

router.get("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid user id" });
    }

    const target = await User.findById(req.params.id).select("-password");
    if (!target || target.blocked) {
      return res.status(404).json({ message: "User not found" });
    }

    const followers = await User.countDocuments({
      following: target._id,
      blocked: { $ne: true },
    });

    return res.json({ user: target, followers });
  } catch {
    return res.status(500).json({ message: "Failed to load profile" });
  }
});

router.post("/:id/follow", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid user id" });
    }
    if (String(req.params.id) === String(req.user._id)) {
      return res.status(400).json({ message: "You cannot follow yourself" });
    }

    const target = await User.findById(req.params.id).select("-password");
    if (!target || target.blocked) {
      return res.status(404).json({ message: "User not found" });
    }

    const alreadyFollowing = req.user.following.some(
      (id) => String(id) === String(target._id)
    );
    if (alreadyFollowing) {
      req.user.following = req.user.following.filter(
        (id) => String(id) !== String(target._id)
      );
    } else {
      req.user.following.push(target._id);
    }

    await req.user.save();
    return res.json({ user: req.user });
  } catch {
    return res.status(500).json({ message: "Unable to update follow status" });
  }
});

router.delete("/:id", requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid user id" });
    }

    const target = await User.findById(req.params.id);
    if (!target || target.blocked) {
      return res.status(404).json({ message: "User not found" });
    }
    if (String(target._id) === String(req.user._id) || target.role === "admin") {
      return res.status(400).json({ message: "Cannot deactivate an admin profile" });
    }

    target.blocked = true;
    await target.save();
    await Promise.all([
      Post.deleteMany({ author: target._id }),
      User.updateMany({}, { $pull: { following: target._id } }),
    ]);

    return res.json({ ok: true, message: "Profile deactivated" });
  } catch {
    return res.status(500).json({ message: "Unable to deactivate profile" });
  }
});

export default router;
