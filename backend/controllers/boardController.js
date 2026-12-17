// Shared notes + checklist pinned to each chat
const asyncHandler = require("express-async-handler");
const mongoose = require("mongoose");
const Chat = require("../models/chatModel");
const { emitToUsers } = require("../socket");

const loadChat = async (chatId, user, res) => {
  if (!mongoose.isValidObjectId(chatId)) {
    res.status(400);
    throw new Error("Invalid chat id");
  }
  const chat = await Chat.findById(chatId);
  if (!chat) {
    res.status(404);
    throw new Error("Chat not found");
  }
  if (!chat.users.some(u => String(u) === String(user._id))) {
    res.status(403);
    throw new Error("You are not a member of this chat");
  }
  return chat;
};

// the shared board is stored unencrypted, so it's off in secret chats
const loadBoardChat = async (chatId, user, res) => {
  const chat = await loadChat(chatId, user, res);
  if (chat.isSecret) {
    res.status(400);
    throw new Error("Pinned notes aren't available in secret chats");
  }
  return chat;
};

const boardJson = async chatId => {
  const chat = await Chat.findById(chatId)
    .select("board users")
    .populate("board.notesUpdatedBy", "name")
    .populate("board.checklist.addedBy", "name")
    .populate("board.checklist.doneBy", "name");
  return chat.board;
};

// Save, then push the new board to everyone else in the chat
const saveAndBroadcast = async (chat, user, res) => {
  await chat.save();
  const board = await boardJson(chat._id);
  emitToUsers(chat.users, "board updated", { chatId: String(chat._id), board }, user._id);
  res.json(board);
};

// GET /api/chat/:chatId/board
const getBoard = asyncHandler(async (req, res) => {
  const chat = await loadBoardChat(req.params.chatId, req.user, res);
  res.json(await boardJson(chat._id));
});

// PUT /api/chat/:chatId/board/notes   body: { notes }
const updateNotes = asyncHandler(async (req, res) => {
  const chat = await loadBoardChat(req.params.chatId, req.user, res);
  const notes = String(req.body.notes || "");
  if (notes.length > 5000) {
    res.status(400);
    throw new Error("Notes can be at most 5000 characters");
  }
  chat.board.notes = notes;
  chat.board.notesUpdatedBy = req.user._id;
  chat.board.notesUpdatedAt = new Date();
  await saveAndBroadcast(chat, req.user, res);
});

// POST /api/chat/:chatId/board/checklist   body: { text }
const addItem = asyncHandler(async (req, res) => {
  const chat = await loadBoardChat(req.params.chatId, req.user, res);
  const text = String(req.body.text || "").trim();
  if (!text || text.length > 200) {
    res.status(400);
    throw new Error("Checklist items must be 1 to 200 characters");
  }
  if (chat.board.checklist.length >= 100) {
    res.status(400);
    throw new Error("A checklist can have at most 100 items");
  }
  chat.board.checklist.push({ text, addedBy: req.user._id });
  await saveAndBroadcast(chat, req.user, res);
});

// PUT /api/chat/:chatId/board/checklist/:itemId   body: { done?, text? }
const updateItem = asyncHandler(async (req, res) => {
  const chat = await loadBoardChat(req.params.chatId, req.user, res);
  const item = chat.board.checklist.id(req.params.itemId);
  if (!item) {
    res.status(404);
    throw new Error("Checklist item not found");
  }
  if (typeof req.body.done === "boolean") {
    item.done = req.body.done;
    item.doneBy = req.body.done ? req.user._id : null;
  }
  if (typeof req.body.text === "string" && req.body.text.trim()) item.text = req.body.text.trim().slice(0, 200);
  await saveAndBroadcast(chat, req.user, res);
});

// DELETE /api/chat/:chatId/board/checklist/:itemId
const deleteItem = asyncHandler(async (req, res) => {
  const chat = await loadBoardChat(req.params.chatId, req.user, res);
  chat.board.checklist = chat.board.checklist.filter(i => String(i._id) !== String(req.params.itemId));
  await saveAndBroadcast(chat, req.user, res);
});

module.exports = { getBoard, updateNotes, addItem, updateItem, deleteItem, loadChat };
