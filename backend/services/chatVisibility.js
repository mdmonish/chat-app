// Per-user "clear chat" / "delete chat" bookkeeping (stored on ChatRead)
const ChatRead = require("../models/chatReadModel");

const clearedAtFor = async (userId, chatId) => {
  const r = await ChatRead.findOne({ user: userId, chat: chatId }).select("clearedAt");
  return (r && r.clearedAt) || null;
};

// Map chatId -> clearedAt for the chats this user has cleared
const clearedMap = async (userId, chatIds) => {
  const reads = await ChatRead.find({ user: userId, chat: { $in: chatIds }, clearedAt: { $ne: null } }).select("chat clearedAt");
  return new Map(reads.map(r => [String(r.chat), r.clearedAt]));
};

const setCleared = (userId, chatId, { hide }) => {
  const now = new Date();
  return ChatRead.findOneAndUpdate(
    { user: userId, chat: chatId },
    { $set: { clearedAt: now, lastReadAt: now, hidden: Boolean(hide) } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
};

const unhide = (userId, chatId) => ChatRead.updateOne({ user: userId, chat: chatId, hidden: true }, { $set: { hidden: false } });

module.exports = { clearedAtFor, clearedMap, setCleared, unhide };
