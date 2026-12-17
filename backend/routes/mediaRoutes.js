const express = require("express");
const asyncHandler = require("express-async-handler");
const rl = require("express-rate-limit");
const { protect } = require("../middleware/authMiddleware");
const giphy = require("../services/giphy");

const rateLimit = rl.rateLimit || rl;
const router = express.Router();

const gifLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 200,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: req => `gif:${req.user ? req.user._id : "anon"}`,
  message: { message: "Too many GIF searches this hour — try again later." },
});

// GET /api/gifs?q=&kind=gifs|stickers&offset=
router.get(
  "/gifs",
  protect,
  gifLimiter,
  asyncHandler(async (req, res) => {
    if (!giphy.isEnabled()) {
      res.status(503);
      throw new Error("GIFs aren't set up on this server (GIPHY_API_KEY missing)");
    }
    try {
      res.json(await giphy.search({ q: req.query.q, kind: req.query.kind, offset: Math.min(parseInt(req.query.offset, 10) || 0, 4900) }));
    } catch (err) {
      res.status(502);
      throw new Error("GIF search is unavailable right now");
    }
  })
);

// GET /api/calls/ice-servers — STUN/TURN servers for voice & video calls
router.get("/calls/ice-servers", protect, (req, res) => {
  const iceServers = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];
  if (process.env.TURN_URLS) {
    iceServers.push({
      urls: process.env.TURN_URLS.split(",").map(u => u.trim()).filter(Boolean),
      username: process.env.TURN_USERNAME || undefined,
      credential: process.env.TURN_CREDENTIAL || undefined,
    });
  }
  res.json({ iceServers });
});

module.exports = router;
