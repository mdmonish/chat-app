// Read tracking (unread counts and ✓✓ read receipts)
const asyncHandler = require("express-async-handler");
const ChatRead = require("../models/chatReadModel");
const { loadChat } = require("./boardController");
const { emitToUsers } = require("../socket");

// GET /api/chat/:chatId/read  -> { lastReadAt, members: [{ user, lastReadAt }] }
// members = when everyone in the chat last read it (for ✓✓ read receipts)
const getLastRead = asyncHandler(async (req, res) => {
  const chat = await loadChat(req.params.chatId, req.user, res);
  const reads = await ChatRead.find({ chat: chat._id, user: { $in: chat.users } });
  const mine = reads.find(r => String(r.user) === String(req.user._id));
  res.json({
    lastReadAt: mine ? mine.lastReadAt : null,
    members: reads.map(r => ({ user: String(r.user), lastReadAt: r.lastReadAt })),
  });
});

// POST /api/chat/:chatId/read  -> marks the chat as read now
const markRead = asyncHandler(async (req, res) => {
  const chat = await loadChat(req.params.chatId, req.user, res);
  const read = await ChatRead.findOneAndUpdate(
    { user: req.user._id, chat: req.params.chatId },
    { lastReadAt: new Date() },
    { upsert: true, new: true }
  );
  // tell the others, so their ✓✓ turn blue
  emitToUsers(chat.users, "chat read", { chatId: String(chat._id), user: String(req.user._id), lastReadAt: read.lastReadAt }, req.user._id);
  res.json({ lastReadAt: read.lastReadAt });
});

module.exports = { getLastRead, markRead };
