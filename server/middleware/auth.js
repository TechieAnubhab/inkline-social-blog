import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import User from "../models/User.js";

/** Return the JWT signing secret with a safe development fallback. */
export function getJwtSecret() {
  return process.env.JWT_SECRET || "dev_secret";
}

/** Escape regex metacharacters in user-supplied search strings. */
export function escapeRegex(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Verify Bearer JWT and attach active user to req.user. */
export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!token) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const payload = jwt.verify(token, getJwtSecret());
    if (!mongoose.isValidObjectId(payload?.id)) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const user = await User.findById(payload.id).select("-password");
    if (!user || user.blocked) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
}

/** Restrict route access to admin accounts. */
export function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }
  return next();
}
