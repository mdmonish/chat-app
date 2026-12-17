const mongoose = require("mongoose");

// Public key of one device, used to start secret (end-to-end encrypted) chats.
// The matching private key never leaves the device.
const deviceKeyModel = mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    deviceId: { type: String, required: true },
    publicKey: { type: String, required: true }, // JWK JSON (ECDH P-256)
    label: { type: String, default: "" },
  },
  { timestamps: true }
);

deviceKeyModel.index({ user: 1, deviceId: 1 }, { unique: true });

module.exports = mongoose.model("DeviceKey", deviceKeyModel);
