const asyncHandler = require("express-async-handler");
const PushSubscription = require("../models/pushSubscriptionModel");

// POST /api/push/subscribe   body: browser PushSubscription JSON
const subscribe = asyncHandler(async (req, res) => {
  const { endpoint, keys } = req.body || {};
  if (!/^https:\/\//.test(String(endpoint || "")) || !keys || !keys.p256dh || !keys.auth) {
    res.status(400);
    throw new Error("Invalid push subscription");
  }
  await PushSubscription.findOneAndUpdate(
    { endpoint },
    { user: req.user._id, endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } },
    { upsert: true }
  );
  res.status(201).json({ ok: true });
});

// POST /api/push/unsubscribe   body: { endpoint }
const unsubscribe = asyncHandler(async (req, res) => {
  await PushSubscription.deleteOne({ endpoint: String((req.body && req.body.endpoint) || ""), user: req.user._id });
  res.json({ ok: true });
});

module.exports = { subscribe, unsubscribe };
