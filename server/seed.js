import dotenv from "dotenv";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import User from "./models/User.js";
import Post from "./models/Post.js";
import Message from "./models/Message.js";

dotenv.config();

await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/inkline_blog");

await Promise.all([User.deleteMany({}), Post.deleteMany({}), Message.deleteMany({})]);

const admin = await User.create({
  name: "Aarav Mehta",
  email: "admin@inkline.test",
  password: await bcrypt.hash("admin123", 10),
  role: "admin",
  bio: "Community editor keeping the discussion useful, kind, and sharp.",
  color: "#0d7c66",
});

const mira = await User.create({
  name: "Mira Kapoor",
  email: "mira@inkline.test",
  password: await bcrypt.hash("user123", 10),
  role: "user",
  bio: "Writes about product thinking, career growth, and tiny rituals that make work better.",
  color: "#b8442b",
});

const dev = await User.create({
  name: "Dev Rao",
  email: "dev@inkline.test",
  password: await bcrypt.hash("user123", 10),
  role: "user",
  bio: "Engineer, reader, and compulsive answer collector.",
  color: "#3f6ea8",
});

admin.following = [mira._id, dev._id];
mira.following = [dev._id];
dev.following = [mira._id];
await Promise.all([admin.save(), mira.save(), dev.save()]);

await Post.create([
  {
    author: mira._id,
    topic: "Career",
    title: "What changed when I started writing short answers daily?",
    body: "I stopped treating every idea like it needed a grand essay. A useful answer can be compact, practical, and still leave someone with a better next step.",
    likes: [admin._id, dev._id],
    comments: [{ user: dev._id, body: "This is exactly why smaller writing habits stick." }],
  },
  {
    author: dev._id,
    topic: "Technology",
    title: "How do you decide whether a feature belongs in version one?",
    body: "I ask whether the user can complete the core promise without it. If yes, it becomes a follow-up. If no, it gets designed properly instead of being squeezed in at the end.",
    likes: [mira._id],
  },
]);

await Message.create([
  { user: mira._id, body: "Welcome to the live room. Share ideas, not spam." },
  { user: admin._id, body: "Admin tools are active here too. Keep it clean." },
]);

console.log("Seed complete");
await mongoose.disconnect();
