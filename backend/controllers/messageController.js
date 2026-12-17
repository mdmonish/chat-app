const asyncHandler = require("express-async-handler");
const mongoose = require("mongoose");
const Message = require("../models/messageModel");
const Chat = require("../models/chatModel");
const User = require("../models/userModel");
const { emitToUsers } = require("../socket");
const push = require("../services/push");
const ai = require("../services/ai");
const fileStore = require("../services/fileStore");
const visibility = require("../services/chatVisibility");

const ALLOWED_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
const DISAPPEAR_TIMERS = [3600, 86400, 604800]; // 1 hour, 24 hours, 7 days
const SEEN_GRACE_SECONDS = 10; // "after seen" moments vanish shortly after everyone has seen them
const EDIT_WINDOW_MS = 48 * 60 * 60 * 1000; // messages can be edited for 48 hours
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const CLOUDINARY_URL = /^https:\/\/res\.cloudinary\.com\//;
const GIPHY_URL = /^https:\/\/(media\d*|i)\.giphy\.com\//;
const fmtDuration = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

const httpError = (res, code, message) => {
  res.status(code);
  return new Error(message);
};

const ensureMember = async (chatId, user, res) => {
  if (!mongoose.isValidObjectId(chatId)) throw httpError(res, 400, "Invalid chat id");
  const chat = await Chat.findById(chatId);
  if (!chat) throw httpError(res, 404, "Chat not found");
  if (!chat.users.some(u => String(u) === String(user._id))) {
    throw httpError(res, 403, "You are not a member of this chat");
  }
  return chat;
};

// Everything the client needs to render a message
const populateMessage = query =>
  query
    .populate("sender", "name pic email")
    .populate({
      path: "chat",
      select: "-board",
      populate: { path: "users", select: "name pic email status lastSeen" },
    })
    .populate({
      path: "replyTo",
      select: "content type sender createdAt deleted",
      populate: { path: "sender", select: "name pic" },
    })
    .populate("reactions.user", "name pic")
    .populate("poll.options.votes", "name pic");

const notExpired = () => ({ $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] });

// media must live on Cloudinary or in our own file storage
const isMediaUrl = (url, req) => CLOUDINARY_URL.test(url) || fileStore.isOwnFileUrl(url, req);

const checkAttachment = (attachment, res, kind, req) => {
  const a = attachment || {};
  const url = String(a.url || "");
  if (!isMediaUrl(url, req)) throw httpError(res, 400, `Invalid ${kind} URL`);
  const size = Number(a.size) || 0;
  if (size > MAX_UPLOAD_BYTES) throw httpError(res, 400, "Files must be 25 MB or smaller");
  return {
    url,
    name: String(a.name || "").slice(0, 200),
    size,
    mime: String(a.mime || "").slice(0, 100),
    width: Number(a.width) || undefined,
    height: Number(a.height) || undefined,
    caption: String(a.caption || "").trim().slice(0, 1000),
  };
};

// Builds and validates the stored fields for each message type
const buildMessageFields = (body, res, chat, req) => {
  const { type = "text", content, poll, audio, transcript, disappear, attachment, cipher } = body;
  const fields = { type };

  if (chat && chat.isSecret && type !== "secret") throw httpError(res, 400, "Secret chats only accept encrypted messages");
  if (type === "secret" && !(chat && chat.isSecret)) throw httpError(res, 400, "Encrypted messages are only for secret chats");

  if (type === "text") {
    if (!content || !String(content).trim()) throw httpError(res, 400, "Message content is required");
    fields.content = String(content).slice(0, 5000);
  } else if (type === "poll") {
    const question = String((poll && poll.question) || "").trim();
    const seen = new Set();
    const options = ((poll && poll.options) || [])
      .map(o => String(o || "").trim())
      .filter(o => o && !seen.has(o.toLowerCase()) && seen.add(o.toLowerCase()));
    if (!question) throw httpError(res, 400, "Poll question is required");
    if (question.length > 200) throw httpError(res, 400, "Poll question is too long");
    if (options.length < 2 || options.length > 10) throw httpError(res, 400, "A poll needs 2 to 10 different options");
    if (options.some(o => o.length > 100)) throw httpError(res, 400, "Poll options must be 100 characters or less");
    fields.poll = { question, options: options.map(text => ({ text, votes: [] })), multiple: Boolean(poll.multiple) };
    fields.content = `📊 Poll: ${question}`;
  } else if (type === "voice") {
    const url = String((audio && audio.url) || "");
    if (!isMediaUrl(url, req)) throw httpError(res, 400, "Invalid voice note URL");
    const duration = Math.max(0, Math.min(Number(audio.duration) || 0, 600));
    fields.audio = { url, duration };
    const text = String(transcript || "").trim().slice(0, 5000);
    if (text) fields.transcript = text;
    fields.content = "🎤 Voice message";
  } else if (type === "image") {
    fields.attachment = checkAttachment(attachment, res, "image", req);
    fields.content = fields.attachment.caption ? `📷 ${fields.attachment.caption}` : "📷 Photo";
  } else if (type === "video") {
    fields.attachment = checkAttachment(attachment, res, "video", req);
    fields.content = fields.attachment.caption ? `🎬 ${fields.attachment.caption}` : "🎬 Video";
  } else if (type === "file") {
    fields.attachment = checkAttachment(attachment, res, "file", req);
    const isAudio = /^audio\//.test(fields.attachment.mime);
    fields.content = `${isAudio ? "🎵" : "📎"} ${fields.attachment.name || (isAudio ? "Audio" : "File")}`;
  } else if (type === "call") {
    if (chat && chat.isGroupChat) throw httpError(res, 400, "Calls are one-to-one");
    const c = body.call || {};
    if (!["completed", "missed", "declined", "failed"].includes(c.status)) throw httpError(res, 400, "Invalid call status");
    const duration = Math.max(0, Math.min(Number(c.duration) || 0, 6 * 3600));
    fields.call = { video: Boolean(c.video), status: c.status, duration };
    const kind = c.video ? "video call" : "voice call";
    fields.content =
      c.status === "completed"
        ? `${c.video ? "🎥" : "📞"} ${kind[0].toUpperCase() + kind.slice(1)} · ${fmtDuration(duration)}`
        : `${c.video ? "🎥" : "📞"} ${c.status === "missed" ? "Missed" : c.status === "declined" ? "Declined" : "Failed"} ${kind}`;
    return fields; // call logs never disappear
  } else if (type === "gif") {
    const g = body.gif || {};
    const mp4 = String(g.mp4 || "");
    const webp = String(g.webp || "");
    if ((!mp4 && !webp) || (mp4 && !GIPHY_URL.test(mp4)) || (webp && !GIPHY_URL.test(webp))) throw httpError(res, 400, "Invalid GIF");
    fields.gif = {
      id: String(g.id || "").slice(0, 64),
      kind: g.kind === "sticker" ? "sticker" : "gif",
      title: String(g.title || "").slice(0, 200),
      mp4,
      webp,
      width: Math.min(Math.max(Number(g.width) || 200, 20), 1000),
      height: Math.min(Math.max(Number(g.height) || 200, 20), 1000),
    };
    fields.content = fields.gif.kind === "sticker" ? "🧩 Sticker" : "🎞️ GIF";
  } else if (type === "secret") {
    const iv = String((cipher && cipher.iv) || "");
    const data = String((cipher && cipher.data) || "");
    if (!/^[A-Za-z0-9+/=]{12,40}$/.test(iv) || !/^[A-Za-z0-9+/=]{4,40000}$/.test(data)) {
      throw httpError(res, 400, "Invalid encrypted message");
    }
    fields.cipher = { iv, data };
    fields.content = "🔒 Encrypted message";
  } else {
    throw httpError(res, 400, "Unknown message type");
  }

  if (disappear && disappear.mode === "timer") {
    const seconds = Number(disappear.seconds);
    if (!DISAPPEAR_TIMERS.includes(seconds)) throw httpError(res, 400, "Unsupported disappearing timer");
    fields.disappear = { mode: "timer", seconds };
    fields.expiresAt = new Date(Date.now() + seconds * 1000);
  } else if (disappear && disappear.mode === "seen") {
    fields.disappear = { mode: "seen" };
  }
  return fields;
};

// Create a message and return it fully populated. Shared with the scheduler.
// Thread replies don't change the chat's "latest message".
const createMessage = async ({ senderId, chatId, fields, replyTo = null, threadRoot = null }) => {
  const created = await Message.create({ sender: senderId, chat: chatId, replyTo, threadRoot, ...fields });
  if (!threadRoot) await Chat.findByIdAndUpdate(chatId, { latestMessage: created._id });
  return populateMessage(Message.findById(created._id));
};

// Secret chats: only the two bound devices may post
const checkSecretSender = (chat, user, deviceId, res) => {
  const s = chat.secret || {};
  if (!s.acceptorDevice) throw httpError(res, 400, "This secret chat hasn't been accepted yet");
  const isInitiator = String(s.initiator) === String(user._id);
  const expected = isInitiator ? s.initiatorDevice : s.acceptorDevice;
  if (!deviceId || deviceId !== expected) throw httpError(res, 403, "This secret chat lives on another device");
};

// POST /api/message
// body: { chatId, type?, content?, poll?, audio?, transcript?, attachment?, cipher?, deviceId?,
//         replyTo?, threadRoot?, disappear? }
const sendMessage = asyncHandler(async (req, res) => {
  const { chatId, replyTo, threadRoot } = req.body;
  if (!chatId) throw httpError(res, 400, "chatId is required");
  const chat = await ensureMember(chatId, req.user, res);
  if (chat.isSecret) checkSecretSender(chat, req.user, req.body.deviceId, res);
  const fields = buildMessageFields(req.body, res, chat, req);

  let replyToId = null;
  if (replyTo) {
    if (!mongoose.isValidObjectId(replyTo)) throw httpError(res, 400, "Invalid replyTo id");
    const original = await Message.findById(replyTo).select("chat");
    if (!original || String(original.chat) !== String(chatId)) {
      throw httpError(res, 400, "You can only reply to a message in the same chat");
    }
    replyToId = original._id;
  }

  let rootId = null;
  if (threadRoot) {
    if (chat.isSecret) throw httpError(res, 400, "Threads aren't available in secret chats");
    if (!mongoose.isValidObjectId(threadRoot)) throw httpError(res, 400, "Invalid thread id");
    const root = await Message.findById(threadRoot).select("chat threadRoot deleted");
    if (!root || String(root.chat) !== String(chatId) || root.threadRoot) throw httpError(res, 400, "Invalid thread");
    rootId = root._id;
  }

  const message = await createMessage({ senderId: req.user._id, chatId, fields, replyTo: replyToId, threadRoot: rootId });

  if (rootId) {
    await Message.updateOne({ _id: rootId }, { $inc: { threadCount: 1 }, threadLastAt: new Date() });
    const root = await populateMessage(Message.findById(rootId));
    emitToUsers(chat.users, "message updated", root);
  }

  push.notifyNewMessage(message);
  res.json(message);
});

// GET /api/message/:chatId?before=<ISO date>&limit=50
// Newest page first; returned oldest→newest. Thread replies are excluded.
const allMessages = asyncHandler(async (req, res) => {
  await ensureMember(req.params.chatId, req.user, res);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 200);
  const filter = { chat: req.params.chatId, threadRoot: null, ...notExpired() };
  if (req.query.before) {
    const before = new Date(req.query.before);
    if (Number.isNaN(before.getTime())) throw httpError(res, 400, "Invalid 'before' date");
    filter.createdAt = { $lt: before };
  }
  // hide what this user cleared
  const clearedAt = await visibility.clearedAtFor(req.user._id, req.params.chatId);
  if (clearedAt) filter.createdAt = { ...(filter.createdAt || {}), $gt: clearedAt };
  const page = await populateMessage(Message.find(filter).sort({ createdAt: -1 }).limit(limit));
  res.json(page.reverse());
});

const loadMessageForMember = async (messageId, user, res) => {
  if (!mongoose.isValidObjectId(messageId)) throw httpError(res, 400, "Invalid message id");
  const message = await Message.findById(messageId);
  if (!message) throw httpError(res, 404, "Message not found");
  const chat = await ensureMember(message.chat, user, res);
  return { message, chat };
};

// GET /api/message/:messageId/thread -> { root, replies }
const getThread = asyncHandler(async (req, res) => {
  const { message } = await loadMessageForMember(req.params.messageId, req.user, res);
  const rootId = message.threadRoot || message._id;
  const [root, replies] = await Promise.all([
    populateMessage(Message.findById(rootId)),
    populateMessage(Message.find({ threadRoot: rootId, ...notExpired() })).sort({ createdAt: 1 }),
  ]);
  res.json({ root, replies });
});

// PUT /api/message/:messageId   body: { content }  — edit your own text message
const editMessage = asyncHandler(async (req, res) => {
  const { message, chat } = await loadMessageForMember(req.params.messageId, req.user, res);
  if (String(message.sender) !== String(req.user._id)) throw httpError(res, 403, "You can only edit your own messages");
  if (message.deleted) throw httpError(res, 400, "This message was deleted");
  if (message.type !== "text") throw httpError(res, 400, "Only text messages can be edited");
  if (Date.now() - message.createdAt.getTime() > EDIT_WINDOW_MS) throw httpError(res, 400, "Messages can only be edited for 48 hours");
  const content = String(req.body.content || "").trim();
  if (!content) throw httpError(res, 400, "Message can't be empty");

  message.content = content.slice(0, 5000);
  message.editedAt = new Date();
  message.translations = undefined; // old translations no longer match
  await message.save();

  const updated = await populateMessage(Message.findById(message._id));
  emitToUsers(chat.users, "message updated", updated, req.user._id);
  res.json(updated);
});

// DELETE /api/message/:messageId — delete your own message for everyone
const deleteMessage = asyncHandler(async (req, res) => {
  const { message, chat } = await loadMessageForMember(req.params.messageId, req.user, res);
  if (String(message.sender) !== String(req.user._id)) throw httpError(res, 403, "You can only delete your own messages");

  message.deleted = true;
  message.content = "🚫 This message was deleted";
  message.type = "text";
  ["poll", "audio", "transcript", "attachment", "cipher", "translations", "disappear"].forEach(f => {
    message[f] = undefined;
  });
  message.reactions = [];
  await message.save();

  const updated = await populateMessage(Message.findById(message._id));
  emitToUsers(chat.users, "message updated", updated, req.user._id);
  res.json(updated);
});

// PUT /api/message/:messageId/react   body: { emoji }
const reactToMessage = asyncHandler(async (req, res) => {
  const { emoji } = req.body;
  if (!ALLOWED_REACTIONS.includes(emoji)) throw httpError(res, 400, "Unsupported reaction");
  const { message } = await loadMessageForMember(req.params.messageId, req.user, res);
  if (message.deleted) throw httpError(res, 400, "This message was deleted");

  const mine = message.reactions.find(r => String(r.user) === String(req.user._id));
  if (mine && mine.emoji === emoji) {
    message.reactions = message.reactions.filter(r => String(r.user) !== String(req.user._id));
  } else if (mine) {
    mine.emoji = emoji;
  } else {
    message.reactions.push({ user: req.user._id, emoji });
  }
  await message.save();

  res.json(await populateMessage(Message.findById(message._id)));
});

// PUT /api/message/:messageId/vote   body: { optionIndex }
const votePoll = asyncHandler(async (req, res) => {
  const { message, chat } = await loadMessageForMember(req.params.messageId, req.user, res);
  if (message.type !== "poll" || !message.poll) throw httpError(res, 400, "This message is not a poll");
  const index = Number(req.body.optionIndex);
  if (!Number.isInteger(index) || index < 0 || index >= message.poll.options.length) {
    throw httpError(res, 400, "Invalid option");
  }

  const me = req.user._id;
  const alreadyChosen = message.poll.options[index].votes.some(v => String(v) === String(me));
  const path = `poll.options.${index}.votes`;

  if (alreadyChosen) {
    await Message.updateOne({ _id: message._id }, { $pull: { [path]: me } });
  } else {
    if (!message.poll.multiple) {
      await Message.updateOne({ _id: message._id }, { $pull: { "poll.options.$[].votes": me } });
    }
    await Message.updateOne({ _id: message._id }, { $addToSet: { [path]: me } });
  }

  const updated = await populateMessage(Message.findById(message._id));
  emitToUsers(chat.users, "message updated", updated, me);
  res.json(updated);
});

// POST /api/message/seen   body: { ids: [...] }
const markSeen = asyncHandler(async (req, res) => {
  const ids = (Array.isArray(req.body.ids) ? req.body.ids : []).filter(id => mongoose.isValidObjectId(id)).slice(0, 100);
  const updatedMessages = [];

  for (const id of ids) {
    const message = await Message.findOne({ _id: id, "disappear.mode": "seen", expiresAt: null });
    if (!message || String(message.sender) === String(req.user._id)) continue;
    const chat = await Chat.findById(message.chat).select("users");
    if (!chat || !chat.users.some(u => String(u) === String(req.user._id))) continue;

    await Message.updateOne({ _id: id }, { $addToSet: { seenBy: req.user._id } });
    const fresh = await Message.findById(id).select("seenBy sender");
    const recipients = chat.users.filter(u => String(u) !== String(fresh.sender));
    const everyoneSaw = recipients.every(u => fresh.seenBy.some(s => String(s) === String(u)));
    if (everyoneSaw) {
      await Message.updateOne({ _id: id }, { expiresAt: new Date(Date.now() + SEEN_GRACE_SECONDS * 1000) });
      const updated = await populateMessage(Message.findById(id));
      emitToUsers(chat.users, "message updated", updated);
      updatedMessages.push(updated);
    }
  }
  res.json({ updated: updatedMessages });
});

// POST /api/message/:messageId/translate   body: { lang? }  -> { lang, text }
const translateMessage = asyncHandler(async (req, res) => {
  if (!ai.isEnabled()) throw httpError(res, 503, "Translation isn't set up on this server (ANTHROPIC_API_KEY missing)");
  const { message, chat } = await loadMessageForMember(req.params.messageId, req.user, res);
  if (chat.isSecret || message.type === "secret") throw httpError(res, 400, "Secret chat messages can't be translated by the server");
  if (message.deleted) throw httpError(res, 400, "This message was deleted");

  let lang = String(req.body.lang || "").toLowerCase();
  if (!ai.LANGUAGE_NAMES[lang]) {
    const me = await User.findById(req.user._id).select("language");
    lang = (me && me.language) || "en";
  }
  if (!ai.LANGUAGE_NAMES[lang]) lang = "en";

  const source =
    message.type === "voice"
      ? message.transcript
      : message.type === "image"
      ? message.attachment && message.attachment.caption
      : message.type === "poll"
      ? [message.poll.question, ...message.poll.options.map(o => `• ${o.text}`)].join("\n")
      : message.content;
  if (!source || !String(source).trim()) throw httpError(res, 400, "There's no text to translate");

  const cached = message.translations && message.translations.get(lang);
  if (cached) return res.json({ lang, text: cached });

  let text;
  try {
    text = await ai.translate({ text: String(source).slice(0, 4000), lang });
  } catch (err) {
    console.error("Translate failed:", err.message);
    throw httpError(res, 502, "The translation service didn't respond. Please try again.");
  }
  await Message.updateOne({ _id: message._id }, { $set: { [`translations.${lang}`]: text } });
  res.json({ lang, text });
});

// ---------- Search ----------
const escapeRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const searchFilter = q => {
  const rx = { $regex: escapeRegex(q), $options: "i" };
  return {
    deleted: { $ne: true },
    type: { $ne: "secret" },
    $and: [
      notExpired(),
      { $or: [{ content: rx }, { transcript: rx }, { "attachment.caption": rx }, { "attachment.name": rx }, { "poll.question": rx }] },
    ],
  };
};

const readQuery = (req, res) => {
  const q = String(req.query.q || "").trim();
  if (q.length < 2) throw httpError(res, 400, "Type at least 2 characters");
  return q.slice(0, 100);
};

// GET /api/message/:chatId/search?q=
const searchChat = asyncHandler(async (req, res) => {
  const chat = await ensureMember(req.params.chatId, req.user, res);
  const q = readQuery(req, res);
  if (chat.isSecret) return res.json([]); // the server can't read secret chats; the app searches them on the device
  const clearedAt = await visibility.clearedAtFor(req.user._id, chat._id);
  const results = await Message.find({ chat: chat._id, ...(clearedAt ? { createdAt: { $gt: clearedAt } } : {}), ...searchFilter(q) })
    .sort({ createdAt: -1 })
    .limit(50)
    .select("content type sender createdAt threadRoot transcript attachment poll.question")
    .populate("sender", "name pic");
  res.json(results);
});

// GET /api/message/search?q=  — across all my (non-secret) chats
const searchAll = asyncHandler(async (req, res) => {
  const q = readQuery(req, res);
  const chats = await Chat.find({ users: req.user._id, isSecret: { $ne: true } }).select("_id");
  const cleared = await visibility.clearedMap(req.user._id, chats.map(c => c._id));
  const scope = chats.map(c => (cleared.has(String(c._id)) ? { chat: c._id, createdAt: { $gt: cleared.get(String(c._id)) } } : { chat: c._id }));
  if (!scope.length) return res.json([]);
  const results = await Message.find({ $and: [{ $or: scope }, searchFilter(q)] })
    .sort({ createdAt: -1 })
    .limit(40)
    .select("content type sender chat createdAt threadRoot transcript attachment poll.question")
    .populate("sender", "name pic")
    .populate({ path: "chat", select: "chatName isGroupChat users", populate: { path: "users", select: "name pic" } });
  res.json(results);
});

module.exports = {
  searchChat,
  searchAll,
  sendMessage,
  allMessages,
  getThread,
  editMessage,
  deleteMessage,
  reactToMessage,
  votePoll,
  markSeen,
  translateMessage,
  createMessage,
  populateMessage,
  ensureMember,
  notExpired,
  ALLOWED_REACTIONS,
};
