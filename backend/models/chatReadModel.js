const mongoose = require("mongoose");

const { ObjectId } = mongoose.Schema.Types;

// When each user last read each chat (used for "You missed N messages")
const chatReadModel = mongoose.Schema({
  user: { type: ObjectId, ref: "User", required: true },
  chat: { type: ObjectId, ref: "Chat", required: true },
  lastReadAt: { type: Date, default: Date.now },
  // "Clear chat" / "Delete chat" are per person: messages before clearedAt are hidden for this user,
  // and a hidden chat stays out of their list until a newer message arrives.
  clearedAt: { type: Date, default: null },
  hidden: { type: Boolean, default: false },
});

chatReadModel.index({ user: 1, chat: 1 }, { unique: true });

module.exports = mongoose.model("ChatRead", chatReadModel);
