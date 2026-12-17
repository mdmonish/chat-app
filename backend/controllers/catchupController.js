// Read tracking + AI "smart catch-up"
const asyncHandler = require("express-async-handler");
const ChatRead = require("../models/chatReadModel");
const Message = require("../models/messageModel");
const ai = require("../services/ai");
const { loadChat } = require("./boardController");
const { notExpired } = require("./messageController");
const { emitToUsers } = require("../socket");

const MAX_MESSAGES = 300;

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

const describe = m => {
  if (m.type === "poll" && m.poll) {
    const opts = m.poll.options.map(o => `${o.text} (${o.votes.length} votes)`).join(", ");
    return `[poll] ${m.poll.question}: ${opts}`;
  }
  if (m.type === "voice") return m.transcript ? `[voice note] ${m.transcript}` : "[voice note, no transcript]";
  return m.content;
};

// POST /api/chat/:chatId/catchup   body: { since }
const catchUp = asyncHandler(async (req, res) => {
  if (!ai.isEnabled()) {
    res.status(503);
    throw new Error("Smart catch-up isn't set up on this server (ANTHROPIC_API_KEY missing)");
  }
  const chat = await loadChat(req.params.chatId, req.user, res);
  if (chat.isSecret) {
    res.status(400);
    throw new Error("Secret chats can't be summarised — the server can't read them");
  }
  const since = req.body.since ? new Date(req.body.since) : new Date(0);
  if (Number.isNaN(since.getTime())) {
    res.status(400);
    throw new Error("Invalid 'since' date");
  }

  const messages = await Message.find({ chat: chat._id, threadRoot: null, deleted: { $ne: true }, createdAt: { $gt: since }, ...notExpired() })
    .sort({ createdAt: -1 })
    .limit(MAX_MESSAGES)
    .populate("sender", "name");
  messages.reverse();

  if (!messages.length) {
    res.status(400);
    throw new Error("There are no new messages to summarise");
  }

  const lines = messages.map(m => {
    const time = m.createdAt.toISOString().slice(11, 16);
    const who = String(m.sender && m.sender._id) === String(req.user._id) ? `${req.user.name} (reader)` : (m.sender && m.sender.name) || "Someone";
    return `[${time}] ${who}: ${describe(m)}`;
  });

  let summary;
  try {
    summary = await ai.summarizeChat({
      lines,
      readerName: req.user.name,
      chatName: chat.isGroupChat ? chat.chatName : "a one-to-one chat",
    });
  } catch (err) {
    console.error("Catch-up failed:", err.message);
    res.status(502);
    throw new Error("The summary service didn't respond. Please try again.");
  }
  res.json({ summary, count: messages.length });
});

module.exports = { getLastRead, markRead, catchUp };
