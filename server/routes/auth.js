import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { getJwtSecret, requireAuth } from "../middleware/auth.js";

const router = Router();
const avatarColors = ["#0d7c66", "#b8442b", "#3f6ea8", "#8a5a19", "#6d4c9c"];

function signToken(user) {
  return jwt.sign({ id: user._id, role: user.role }, getJwtSecret(), { expiresIn: "7d" });
}

router.post("/register", async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    const role = req.body?.role ? String(req.body.role).trim() : "user";

    if (!name || !email || !password) {
      return res.status(400).json({ message: "Name, email, and password are required" });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: "Please enter a valid email address" });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters" });
    }
    if (!["user", "admin"].includes(role)) {
      return res.status(400).json({ message: "Invalid role selected" });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ message: "An account with this email already exists" });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const color = avatarColors[name.length % avatarColors.length];
    const user = await User.create({
      name,
      email,
      password: passwordHash,
      role,
      color,
    });

    return res.status(201).json({ token: signToken(user), user });
  } catch (error) {
    return res.status(500).json({ message: "Unable to create account" });
  }
});

router.post("/login", async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    const role = req.body?.role ? String(req.body.role).trim() : "";

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ message: "Invalid email or password" });
    }
    if (user.blocked) {
      return res.status(403).json({ message: "This account has been deactivated" });
    }

    const matches = await bcrypt.compare(password, user.password);
    if (!matches) {
      return res.status(401).json({ message: "Invalid email or password" });
    }
    if (role && user.role !== role) {
      return res.status(403).json({ message: `This account is registered as ${user.role}` });
    }

    return res.json({ token: signToken(user), user });
  } catch (error) {
    return res.status(500).json({ message: "Unable to sign in" });
  }
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

export default router;
