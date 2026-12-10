import { Router } from "express";
import mongoose from "mongoose";
import Post from "../models/Post.js";
import User from "../models/User.js";
import { escapeRegex, requireAuth } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);

function populatePost(queryOrDoc) {
  return queryOrDoc
    .populate("author", "name role color blocked")
    .populate("comments.user", "name role color");
}

router.get("/", async (req, res) => {
  try {
    const search = String(req.query.q || "").trim();
    const feed = String(req.query.feed || "all");
    const authorId = String(req.query.author || "").trim();
    const filter = {};

    if (authorId) {
      if (!mongoose.isValidObjectId(authorId)) {
        return res.status(400).json({ message: "Invalid author id" });
      }
      filter.author = authorId;
    } else if (feed === "following") {
      filter.author = { $in: req.user.following };
    }

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      const matchingAuthors = await User.find({
        name: regex,
        blocked: { $ne: true },
      }).select("_id");
      const authorIds = matchingAuthors.map((u) => u._id);

      filter.$or = [
        { title: regex },
        { body: regex },
        { topic: regex },
        ...(authorIds.length ? [{ author: { $in: authorIds } }] : []),
      ];
    }

    const posts = await populatePost(Post.find(filter).sort({ createdAt: -1 }));
    const visiblePosts = posts.filter((post) => post.author && !post.author.blocked);
    return res.json(visiblePosts);
  } catch {
    return res.status(500).json({ message: "Failed to load posts" });
  }
});

router.post("/", async (req, res) => {
  try {
    const title = String(req.body?.title || "").trim();
    const body = String(req.body?.body || "").trim();
    const topic = String(req.body?.topic || "Technology").trim() || "Technology";

    if (!title || !body) {
      return res.status(400).json({ message: "Title and body are required" });
    }

    const post = await Post.create({
      author: req.user._id,
      title,
      body,
      topic,
    });
    const populated = await populatePost(Post.findById(post._id));
    return res.status(201).json(populated);
  } catch {
    return res.status(500).json({ message: "Unable to publish post" });
  }
});

router.post("/:id/like", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid post id" });
    }

    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ message: "Post not found" });
    }

    const alreadyLiked = post.likes.some((id) => String(id) === String(req.user._id));
    if (alreadyLiked) {
      post.likes = post.likes.filter((id) => String(id) !== String(req.user._id));
    } else {
      post.likes.push(req.user._id);
    }

    await post.save();
    const populated = await populatePost(Post.findById(post._id));
    return res.json(populated);
  } catch {
    return res.status(500).json({ message: "Unable to update like" });
  }
});

router.post("/:id/comments", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid post id" });
    }

    const body = String(req.body?.body || "").trim();
    if (!body) {
      return res.status(400).json({ message: "Comment cannot be empty" });
    }

    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ message: "Post not found" });
    }

    post.comments.push({ user: req.user._id, body });
    await post.save();
    const populated = await populatePost(Post.findById(post._id));
    return res.status(201).json(populated);
  } catch {
    return res.status(500).json({ message: "Unable to add comment" });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid post id" });
    }

    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ message: "Post not found" });
    }

    const canDelete =
      req.user.role === "admin" || String(post.author) === String(req.user._id);
    if (!canDelete) {
      return res.status(403).json({ message: "Not allowed to delete this post" });
    }

    await post.deleteOne();
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ message: "Unable to delete post" });
  }
});

export default router;
