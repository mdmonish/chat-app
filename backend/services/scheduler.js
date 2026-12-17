// Sends scheduled messages when they're due.
// Checks every 15 seconds. If the server was asleep (e.g. Render free plan),
// overdue messages are sent as soon as it wakes up.
const ScheduledMessage = require("../models/scheduledMessageModel");
const Chat = require("../models/chatModel");
const { createMessage } = require("../controllers/messageController");
const { emitToUsers } = require("../socket");
const push = require("./push");
const { nextOccurrence } = require("./recurrence");

const INTERVAL_MS = 15 * 1000;
let running = false;

const sendDue = async () => {
  if (running) return;
  running = true;
  try {
    for (let i = 0; i < 25; i++) {
      // claim one due job atomically so it's never sent twice
      const job = await ScheduledMessage.findOneAndUpdate(
        { status: "pending", sendAt: { $lte: new Date() } },
        { status: "sending" },
        { new: true, sort: { sendAt: 1 } }
      );
      if (!job) break;

      try {
        const chat = await Chat.findById(job.chat).select("users");
        if (!chat || !chat.users.some(u => String(u) === String(job.sender))) {
          throw new Error("Sender is no longer in this chat");
        }
        const message = await createMessage({
          senderId: job.sender,
          chatId: job.chat,
          fields: { type: "text", content: job.content },
        });
        job.message = message._id;
        job.sentCount += 1;
        job.lastSentAt = new Date();
        const next = nextOccurrence(job.sendAt, job.repeat, job.timezone, job.anchorDay);
        if (next) {
          // repeating: stay pending and move to the next date
          job.sendAt = next;
          job.status = "pending";
        } else {
          job.status = "sent";
        }
        await job.save();

        emitToUsers(chat.users, "message received", message); // everyone, including the sender
        push.notifyNewMessage(message);
        emitToUsers([job.sender], "scheduled sent", {
          id: String(job._id),
          chatId: String(job.chat),
          nextSendAt: next ? next.toISOString() : null,
        });
      } catch (err) {
        job.status = "failed";
        job.error = err.message;
        await job.save();
        emitToUsers([job.sender], "scheduled sent", { id: String(job._id), chatId: String(job.chat), failed: true });
      }
    }
  } catch (err) {
    console.error("Scheduler error:", err.message);
  } finally {
    running = false;
  }
};

const startScheduler = async () => {
  // jobs left "sending" by a crash go back in the queue
  await ScheduledMessage.updateMany(
    { status: "sending", updatedAt: { $lt: new Date(Date.now() - 5 * 60 * 1000) } },
    { status: "pending" }
  ).catch(() => {});
  sendDue();
  return setInterval(sendDue, INTERVAL_MS);
};

module.exports = { startScheduler, sendDue };
