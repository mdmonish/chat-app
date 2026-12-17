const mongoose = require("mongoose");

const { ObjectId } = mongoose.Schema.Types;

const reactionSchema = mongoose.Schema(
  {
    user: { type: ObjectId, ref: "User", required: true },
    emoji: { type: String, required: true },
  },
  { _id: false }
);

const pollSchema = mongoose.Schema(
  {
    question: { type: String, required: true, trim: true },
    options: [
      {
        text: { type: String, required: true, trim: true },
        votes: [{ type: ObjectId, ref: "User" }],
      },
    ],
    multiple: { type: Boolean, default: false }, // allow choosing several options
  },
  { _id: false }
);

const audioSchema = mongoose.Schema(
  {
    url: { type: String, required: true },
    duration: { type: Number, default: 0 }, // seconds
  },
  { _id: false }
);

const attachmentSchema = mongoose.Schema(
  {
    url: { type: String, required: true },
    name: { type: String, default: "" },
    size: { type: Number, default: 0 }, // bytes
    mime: { type: String, default: "" },
    width: { type: Number },
    height: { type: Number },
    caption: { type: String, default: "" },
  },
  { _id: false }
);

// End-to-end encrypted payload (secret chats). The server only ever sees this.
const cipherSchema = mongoose.Schema(
  {
    iv: { type: String, required: true }, // base64
    data: { type: String, required: true }, // base64 AES-GCM ciphertext
  },
  { _id: false }
);

// Voice / video call log entry
const callSchema = mongoose.Schema(
  {
    video: { type: Boolean, default: false },
    status: { type: String, enum: ["completed", "missed", "declined", "failed"], required: true },
    duration: { type: Number, default: 0 }, // seconds
  },
  { _id: false }
);

// GIF or sticker from GIPHY
const gifSchema = mongoose.Schema(
  {
    id: { type: String, required: true },
    kind: { type: String, enum: ["gif", "sticker"], default: "gif" },
    title: { type: String, default: "" },
    mp4: { type: String, default: "" }, // small looping video (GIFs)
    webp: { type: String, default: "" }, // animated image (stickers keep transparency)
    width: { type: Number, default: 200 },
    height: { type: Number, default: 200 },
  },
  { _id: false }
);

const disappearSchema = mongoose.Schema(
  {
    mode: { type: String, enum: ["timer", "seen"], required: true },
    seconds: { type: Number }, // for "timer"
  },
  { _id: false }
);

const messageModel = mongoose.Schema(
  {
    sender: { type: ObjectId, ref: "User" },
    type: { type: String, enum: ["text", "poll", "voice", "image", "video", "file", "secret", "call", "gif"], default: "text" },
    content: { type: String, trim: true }, // text, or a preview line for polls / voice notes
    chat: { type: ObjectId, ref: "Chat" },
    replyTo: { type: ObjectId, ref: "Message", default: null },
    reactions: { type: [reactionSchema], default: [] },

    poll: { type: pollSchema, default: undefined },
    audio: { type: audioSchema, default: undefined },
    transcript: { type: String, default: undefined },
    attachment: { type: attachmentSchema, default: undefined },
    cipher: { type: cipherSchema, default: undefined },
    call: { type: callSchema, default: undefined },
    gif: { type: gifSchema, default: undefined },
    translations: { type: Map, of: String, default: undefined }, // cached translations by language code

    // Editing / deleting
    editedAt: { type: Date, default: null },
    deleted: { type: Boolean, default: false },

    // Topic threads: replies point at their root message
    threadRoot: { type: ObjectId, ref: "Message", default: null },
    threadCount: { type: Number, default: 0 },
    threadLastAt: { type: Date, default: null },

    // Disappearing "moments"
    disappear: { type: disappearSchema, default: undefined },
    seenBy: [{ type: ObjectId, ref: "User" }],
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// MongoDB deletes the message automatically once expiresAt has passed
messageModel.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
messageModel.index({ chat: 1, threadRoot: 1, createdAt: 1 });

const Message = mongoose.model("Message", messageModel);

module.exports = Message;
