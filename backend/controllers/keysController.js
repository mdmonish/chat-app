// Device public keys for secret chats
const asyncHandler = require("express-async-handler");
const DeviceKey = require("../models/deviceKeyModel");

// POST /api/keys   body: { deviceId, publicKey }
const registerKey = asyncHandler(async (req, res) => {
  const { deviceId, publicKey, label } = req.body || {};
  if (!/^[A-Za-z0-9-]{8,64}$/.test(String(deviceId || ""))) {
    res.status(400);
    throw new Error("Invalid device id");
  }
  let jwk;
  try {
    jwk = typeof publicKey === "string" ? JSON.parse(publicKey) : publicKey;
  } catch (e) {
    jwk = null;
  }
  if (!jwk || jwk.kty !== "EC" || jwk.crv !== "P-256" || !jwk.x || !jwk.y || jwk.d) {
    res.status(400);
    throw new Error("Invalid public key");
  }
  const clean = JSON.stringify({ kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y });
  const key = await DeviceKey.findOneAndUpdate(
    { user: req.user._id, deviceId },
    { publicKey: clean, label: String(label || "").slice(0, 60) },
    { upsert: true, new: true }
  );
  res.json({ deviceId: key.deviceId });
});

module.exports = { registerKey };
