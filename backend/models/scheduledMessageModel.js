const mongoose = require("mongoose");

const { ObjectId } = mongoose.Schema.Types;

const scheduledMessageModel = mongoose.Schema(
  {
    sender: { type: ObjectId, ref: "User", required: true },
    chat: { type: ObjectId, ref: "Chat", required: true },
    content: { type: String, required: true, trim: true },
    sendAt: { type: Date, required: true },
    // Repeating schedules: the job stays "pending" and moves to its next date after each send
    repeat: { type: String, enum: ["none", "daily", "weekdays", "weekly", "monthly"], default: "none" },
    timezone: { type: String, default: "UTC" }, // sender's IANA time zone, so "9 AM" stays 9 AM locally
    anchorDay: { type: Number, default: null }, // day of month for monthly repeats
    sentCount: { type: Number, default: 0 },
    lastSentAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ["pending", "sending", "sent", "cancelled", "failed"],
      default: "pending",
    },
    message: { type: ObjectId, ref: "Message", default: null }, // the message it became
    error: { type: String, default: "" },
  },
  { timestamps: true }
);

scheduledMessageModel.index({ status: 1, sendAt: 1 });

module.exports = mongoose.model("ScheduledMessage", scheduledMessageModel);
