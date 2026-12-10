import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import { createServer } from "node:http";
import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import authRoutes from "./routes/auth.js";
import userRoutes from "./routes/users.js";
import postRoutes from "./routes/posts.js";
import chatRoutes from "./routes/chat.js";
import Message from "./models/Message.js";
import User from "./models/User.js";
import { getJwtSecret } from "./middleware/auth.js";

dotenv.config();

const app = express();
const server = createServer(app);
const port = process.env.PORT || 5000;
const allowedOrigins = (
  process.env.CLIENT_URL || "http://127.0.0.1:5173,http://localhost:5173"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const corsOptions = { origin: allowedOrigins, credentials: true };
const __dirname = path.dirname(fileURLToPath(import.meta.url));

app.use(cors(corsOptions));
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (req, res) => {
  res.json({ ok: true, service: "inkline-api" });
});

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/posts", postRoutes);
app.use("/api/chat", chatRoutes);

const io = new Server(server, {
  cors: corsOptions,
});

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error("Missing token"));
    const payload = jwt.verify(token, getJwtSecret());
    const user = await User.findById(payload.id).select("-password");
    if (!user || user.blocked) return next(new Error("Unauthorized"));
    socket.user = user;
    next();
  } catch (error) {
    next(error);
  }
});

io.on("connection", (socket) => {
  socket.on("chat:send", async (body, ack) => {
    try {
      const text = String(body || "").trim();
      if (!text) return ack?.({ ok: false, message: "Message cannot be empty" });
      const message = await Message.create({ user: socket.user._id, body: text });
      const populated = await message.populate("user", "name role color");
      io.emit("chat:new", populated);
      ack?.({ ok: true });
    } catch (error) {
      ack?.({ ok: false, message: "Unable to send message" });
    }
  });
});

const distPath = path.join(__dirname, "..", "dist");
app.use(express.static(distPath));
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api")) return next();
  res.sendFile(path.join(distPath, "index.html"), (error) => {
    if (error) next();
  });
});

mongoose
  .connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/inkline_blog")
  .then(() => {
    server.listen(port, () => {
      console.log(`Inkline API running on http://127.0.0.1:${port}`);
    });
  })
  .catch((error) => {
    console.error("MongoDB connection failed:", error.message);
    process.exit(1);
  });
