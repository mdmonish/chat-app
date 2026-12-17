const asyncHandler = require("express-async-handler");
const mongoose = require("mongoose");
const ScheduledMessage = require("../models/scheduledMessageModel");
const { ensureMember } = require("./messageController");
const { isValidTimeZone, partsIn } = require("../services/recurrence");

const REPEATS = ["none", "daily", "weekdays", "weekly", "monthly"];

const MIN_DELAY_MS = 60 * 1000; // at least 1 minute ahead
const MAX_DELAY_MS = 365 * 24 * 60 * 60 * 1000; // at most 1 year ahead

// POST /api/scheduled   body: { chatId, content, sendAt, repeat?, timezone? }
const createScheduled = asyncHandler(async (req, res) => {
  const { chatId, content, sendAt } = req.body;
  const repeat = REPEATS.includes(req.body.repeat) ? req.body.repeat : "none";
  const timezone = isValidTimeZone(req.body.timezone) ? req.body.timezone : "UTC";
  const text = String(content || "").trim();
  if (!chatId || !text) {
    res.status(400);
    throw new Error("chatId and content are required");
  }
  const when = new Date(sendAt);
  const delay = when.getTime() - Date.now();
  if (Number.isNaN(when.getTime()) || delay < MIN_DELAY_MS - 5000 || delay > MAX_DELAY_MS) {
    res.status(400);
    throw new Error("Pick a time at least 1 minute from now and within a year");
  }
  const chat = await ensureMember(chatId, req.user, res);
  if (chat.isSecret) {
    res.status(400);
    throw new Error("Messages can't be scheduled in secret chats");
  }

  const job = await ScheduledMessage.create({
    sender: req.user._id,
    chat: chatId,
    content: text.slice(0, 5000),
    sendAt: when,
    repeat,
    timezone,
    anchorDay: repeat === "monthly" ? partsIn(when, timezone).d : null,
  });
  res.status(201).json(job);
});

// GET /api/scheduled/:chatId — my pending scheduled messages in this chat
const listScheduled = asyncHandler(async (req, res) => {
  await ensureMember(req.params.chatId, req.user, res);
  const jobs = await ScheduledMessage.find({
    chat: req.params.chatId,
    sender: req.user._id,
    status: "pending",
  }).sort({ sendAt: 1 });
  res.json(jobs);
});

// DELETE /api/scheduled/:id — cancel
const cancelScheduled = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400);
    throw new Error("Invalid id");
  }
  const job = await ScheduledMessage.findOneAndUpdate(
    { _id: req.params.id, sender: req.user._id, status: "pending" },
    { status: "cancelled" },
    { new: true }
  );
  if (!job) {
    res.status(404);
    throw new Error("Scheduled message not found (it may already have been sent)");
  }
  res.json(job);
});

module.exports = { createScheduled, listScheduled, cancelScheduled };
