const mongoose = require("mongoose");
const asyncHandler = require("express-async-handler");
const Chat = require("../models/chatModel");
const User = require("../models/userModel");
const Message = require("../models/messageModel");
const ChatRead = require("../models/chatReadModel");
const visibility = require("../services/chatVisibility");
const { emitToUsers } = require("../socket");
const DeviceKey = require("../models/deviceKeyModel");

const populateChat = query =>
  query
    .populate("users", "-password")
    .populate("groupAdmin", "-password")
    .populate({
      path: "latestMessage",
      populate: { path: "sender", select: "name pic email" },
    });

const isAdmin = (chat, user) =>
  chat.groupAdmin && String(chat.groupAdmin._id || chat.groupAdmin) === String(user._id);

// POST /api/chat — open (or create) a 1:1 chat
const accessChat = asyncHandler(async (req, res) => {
  const { userId } = req.body;
  if (!userId) {
    res.status(400);
    throw new Error("userId is required");
  }

  const existing = await populateChat(
    Chat.findOne({
      isGroupChat: false,
      isSecret: { $ne: true },
      $and: [
        { users: { $elemMatch: { $eq: req.user._id } } },
        { users: { $elemMatch: { $eq: userId } } },
      ],
    })
  );
  if (existing) {
    // reopening a chat you deleted brings it back (its old history stays cleared)
    await visibility.unhide(req.user._id, existing._id);
    const clearedAt = await visibility.clearedAtFor(req.user._id, existing._id);
    const obj = existing.toObject();
    if (clearedAt && obj.latestMessage && new Date(obj.latestMessage.createdAt) <= clearedAt) obj.latestMessage = null;
    return res.send(obj);
  }

  const created = await Chat.create({
    chatName: "sender",
    isGroupChat: false,
    users: [req.user._id, userId],
  });
  const fullChat = await populateChat(Chat.findById(created._id));
  res.status(200).send(fullChat);
});

// GET /api/chat — all chats for the logged-in user, each with my unread count
const fetchChats = asyncHandler(async (req, res) => {
  const results = await populateChat(
    Chat.find({ users: { $elemMatch: { $eq: req.user._id } } })
  ).sort({ updatedAt: -1 });

  const reads = await ChatRead.find({ user: req.user._id, chat: { $in: results.map(c => c._id) } });
  const lastRead = new Map(reads.map(r => [String(r.chat), r.lastReadAt]));
  const readOf = new Map(reads.map(r => [String(r.chat), r]));
  const now = new Date();
  // hide chats this user deleted (until something new arrives) and old previews of cleared chats
  const visible = results.filter(chat => {
    const r = readOf.get(String(chat._id));
    if (!r || !r.hidden) return true;
    const latestAt = chat.latestMessage && chat.latestMessage.createdAt;
    return latestAt && r.clearedAt && latestAt > r.clearedAt;
  });
  const withUnread = await Promise.all(
    visible.map(async chat => {
      const r = readOf.get(String(chat._id));
      const clearedAt = r && r.clearedAt;
      const obj = chat.toObject();
      if (clearedAt && obj.latestMessage && new Date(obj.latestMessage.createdAt) <= clearedAt) obj.latestMessage = null;
      const since = lastRead.get(String(chat._id));
      const unreadCount = since
        ? await Message.countDocuments({
            chat: chat._id,
            threadRoot: null,
            sender: { $ne: req.user._id },
            createdAt: { $gt: since },
            $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
          })
        : 0;
      return { ...obj, unreadCount };
    })
  );
  res.status(200).send(withUnread);
});

// POST /api/chat/secret   body: { userId, deviceId }
// Starts an end-to-end encrypted chat from this device. The other person
// accepts it on one of their devices; only those two devices can read it.
const createSecretChat = asyncHandler(async (req, res) => {
  const { userId, deviceId } = req.body;
  if (!userId || !deviceId) {
    res.status(400);
    throw new Error("userId and deviceId are required");
  }
  if (String(userId) === String(req.user._id)) {
    res.status(400);
    throw new Error("You can't start a secret chat with yourself");
  }
  const other = await User.findById(userId).select("_id");
  const myKey = await DeviceKey.findOne({ user: req.user._id, deviceId });
  if (!other || !myKey) {
    res.status(400);
    throw new Error("Couldn't start the secret chat (device key missing — reload and try again)");
  }
  const created = await Chat.create({
    chatName: "secret",
    isGroupChat: false,
    isSecret: true,
    users: [req.user._id, userId],
    secret: { initiator: req.user._id, initiatorDevice: deviceId, initiatorKey: myKey.publicKey },
  });
  const full = await populateChat(Chat.findById(created._id));
  emitToUsers([userId], "chat created", full);
  res.status(201).json(full);
});

// POST /api/chat/:chatId/secret/accept   body: { deviceId }
const acceptSecretChat = asyncHandler(async (req, res) => {
  const chat = await Chat.findById(req.params.chatId);
  if (!chat || !chat.isSecret || !chat.users.some(u => String(u) === String(req.user._id))) {
    res.status(404);
    throw new Error("Secret chat not found");
  }
  if (String(chat.secret.initiator) === String(req.user._id)) {
    res.status(400);
    throw new Error("Waiting for the other person to accept");
  }
  if (chat.secret.acceptorDevice) {
    res.status(400);
    throw new Error("This secret chat was already accepted on another device");
  }
  const key = await DeviceKey.findOne({ user: req.user._id, deviceId: req.body.deviceId });
  if (!key) {
    res.status(400);
    throw new Error("Device key missing — reload and try again");
  }
  chat.secret.acceptorDevice = key.deviceId;
  chat.secret.acceptorKey = key.publicKey;
  await chat.save();
  const full = await populateChat(Chat.findById(chat._id));
  emitToUsers(chat.users, "chat updated", full, req.user._id);
  res.json(full);
});

// POST /api/chat/group
const createGroupChat = asyncHandler(async (req, res) => {
  if (!req.body.users || !req.body.name) {
    res.status(400);
    throw new Error("Please fill all the fields");
  }

  let users;
  try {
    users = typeof req.body.users === "string" ? JSON.parse(req.body.users) : req.body.users;
  } catch (e) {
    res.status(400);
    throw new Error("Invalid users list");
  }
  if (!Array.isArray(users) || users.length < 2) {
    res.status(400);
    throw new Error("At least 2 other users are required to form a group chat");
  }

  users.push(req.user._id);
  const groupChat = await Chat.create({
    chatName: req.body.name,
    users,
    isGroupChat: true,
    groupAdmin: req.user._id,
  });
  const fullGroupChat = await populateChat(Chat.findById(groupChat._id));
  res.status(200).json(fullGroupChat);
});

const loadGroup = async (chatId, res) => {
  const chat = await Chat.findById(chatId);
  if (!chat || !chat.isGroupChat) {
    res.status(404);
    throw new Error("Group chat not found");
  }
  return chat;
};

// PUT /api/chat/rename
const renameGroup = asyncHandler(async (req, res) => {
  const { chatId, chatName } = req.body;
  if (!chatName) {
    res.status(400);
    throw new Error("Group name is required");
  }
  const chat = await loadGroup(chatId, res);
  if (!isAdmin(chat, req.user)) {
    res.status(403);
    throw new Error("Only the group admin can rename the group");
  }
  chat.chatName = chatName;
  await chat.save();
  res.json(await populateChat(Chat.findById(chatId)));
});

// PUT /api/chat/groupAdd
const addToGroup = asyncHandler(async (req, res) => {
  const { chatId, userId } = req.body;
  const chat = await loadGroup(chatId, res);
  if (!isAdmin(chat, req.user)) {
    res.status(403);
    throw new Error("Only the group admin can add members");
  }
  const added = await populateChat(
    Chat.findByIdAndUpdate(chatId, { $addToSet: { users: userId } }, { new: true })
  );
  res.json(added);
});

// PUT /api/chat/groupRemove — admin removes someone, or a member leaves
const removeFromGroup = asyncHandler(async (req, res) => {
  const { chatId, userId } = req.body;
  const chat = await loadGroup(chatId, res);
  const leaving = String(userId) === String(req.user._id);
  if (!leaving && !isAdmin(chat, req.user)) {
    res.status(403);
    throw new Error("Only the group admin can remove members");
  }

  const update = { $pull: { users: userId } };
  // if the admin leaves, hand admin over to the next member
  if (leaving && isAdmin(chat, req.user)) {
    const next = chat.users.find(u => String(u) !== String(userId));
    update.$set = { groupAdmin: next || null };
  }
  const removed = await populateChat(
    Chat.findByIdAndUpdate(chatId, update, { new: true })
  );
  res.json(removed);
});

const loadMyChat = async (chatId, user, res) => {
  if (!mongoose.isValidObjectId(chatId)) {
    res.status(400);
    throw new Error("Invalid chat id");
  }
  const chat = await Chat.findById(chatId);
  const idOf = u => String((u && u._id) || u);
  if (!chat || !chat.users.some(u => idOf(u) === String(user._id))) {
    res.status(404);
    throw new Error("Chat not found");
  }
  return chat;
};

// POST /api/chat/:chatId/clear — empty the chat for me (others keep their messages)
const clearChat = asyncHandler(async (req, res) => {
  const chat = await loadMyChat(req.params.chatId, req.user, res);
  const read = await visibility.setCleared(req.user._id, chat._id, { hide: false });
  emitToUsers([req.user._id], "chat cleared", { chatId: String(chat._id), clearedAt: read.clearedAt, hidden: false });
  res.json({ chatId: chat._id, clearedAt: read.clearedAt });
});

// DELETE /api/chat/:chatId — delete the chat for me. Groups: you also leave the group.
const deleteChat = asyncHandler(async (req, res) => {
  const chat = await loadMyChat(req.params.chatId, req.user, res);
  let left = false;
  if (chat.isGroupChat) {
    const remaining = chat.users.filter(u => String((u && u._id) || u) !== String(req.user._id));
    if (!remaining.length) {
      await Chat.deleteOne({ _id: chat._id }); // last member: remove the group entirely
    } else {
      const update = { $pull: { users: req.user._id } };
      if (chat.groupAdmin && String(chat.groupAdmin._id || chat.groupAdmin) === String(req.user._id)) update.$set = { groupAdmin: remaining[0]._id || remaining[0] };
      const updated = await populateChat(Chat.findByIdAndUpdate(chat._id, update, { new: true }));
      emitToUsers(remaining, "chat updated", updated);
    }
    left = true;
  }
  const read = await visibility.setCleared(req.user._id, chat._id, { hide: true });
  emitToUsers([req.user._id], "chat cleared", { chatId: String(chat._id), clearedAt: read.clearedAt, hidden: true });
  res.json({ chatId: chat._id, deleted: true, leftGroup: left });
});

module.exports = {
  clearChat,
  deleteChat,
  createSecretChat,
  acceptSecretChat,
  accessChat,
  fetchChats,
  createGroupChat,
  renameGroup,
  addToGroup,
  removeFromGroup,
};
