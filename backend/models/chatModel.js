const mongoose = require("mongoose");

const { ObjectId } = mongoose.Schema.Types;

const checklistItemSchema = mongoose.Schema(
  {
    text: { type: String, required: true, trim: true },
    done: { type: Boolean, default: false },
    addedBy: { type: ObjectId, ref: "User" },
    doneBy: { type: ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

const chatModel = mongoose.Schema(
  {
    chatName: { type: String, trim: true },
    isGroupChat: { type: Boolean, default: false },
    users: [{ type: ObjectId, ref: "User" }],
    latestMessage: { type: ObjectId, ref: "Message" },
    groupAdmin: { type: ObjectId, ref: "User" },

    // Secret chat (end-to-end encrypted, bound to one device on each side)
    isSecret: { type: Boolean, default: false },
    secret: {
      initiator: { type: ObjectId, ref: "User" },
      initiatorDevice: { type: String },
      initiatorKey: { type: String }, // public key (JWK JSON)
      acceptorDevice: { type: String, default: null },
      acceptorKey: { type: String, default: null },
    },

    // Shared notes + checklist pinned to the chat
    board: {
      notes: { type: String, default: "" },
      notesUpdatedBy: { type: ObjectId, ref: "User", default: null },
      notesUpdatedAt: { type: Date, default: null },
      checklist: { type: [checklistItemSchema], default: [] },
    },
  },
  { timestamps: true }
);

const Chat = mongoose.model("Chat", chatModel);

module.exports = Chat;
