// WebRTC call signaling over Socket.io.
// The server only relays connection details (offer/answer/ICE) between the two people;
// the audio/video itself flows directly between their browsers (encrypted by WebRTC).
const Chat = require("../models/chatModel");
const presence = require("./presence");
const push = require("./push");

const calls = new Map(); // callId -> { a, b, aSocket, bSocket, video, chatId }
const RING_TIMEOUT_MS = 60 * 1000;

const attach = (io, socket) => {
  const otherSocketOf = (call, me) => (me === call.a ? call.bSocket : call.aSocket);

  socket.on("call:invite", async payload => {
    const { callId, chatId, to, video } = payload || {};
    if (!socket.userId || !callId || !to || calls.has(callId)) return;
    try {
      const chat = await Chat.findById(chatId).select("users isGroupChat");
      const members = chat ? chat.users.map(String) : [];
      if (!chat || chat.isGroupChat || !members.includes(socket.userId) || !members.includes(String(to))) {
        return socket.emit("call:ended", { callId, reason: "invalid" });
      }
      if (!presence.isOnline(to)) {
        socket.emit("call:ended", { callId, reason: "unavailable" });
        push.notifyUsers([String(to)], {
          title: socket.userName,
          body: `📞 Tried to ${video ? "video" : "voice"} call you`,
          tag: `call-${callId}`,
          url: "/chats",
        });
        return;
      }
      calls.set(callId, { a: socket.userId, b: String(to), aSocket: socket.id, bSocket: null, video: Boolean(video), chatId: String(chatId) });
      io.to(String(to)).emit("call:incoming", {
        callId,
        chatId: String(chatId),
        video: Boolean(video),
        caller: { _id: socket.userId, name: socket.userName, pic: socket.userPic || "" },
      });
      // stop ringing if nobody answers
      setTimeout(() => {
        const c = calls.get(callId);
        if (c && !c.bSocket) {
          calls.delete(callId);
          io.to(c.aSocket).emit("call:ended", { callId, reason: "no-answer" });
          io.to(c.b).emit("call:ended", { callId, reason: "missed" });
        }
      }, RING_TIMEOUT_MS);
    } catch (err) {
      socket.emit("call:ended", { callId, reason: "failed" });
    }
  });

  socket.on("call:accept", ({ callId } = {}) => {
    const c = calls.get(callId);
    if (!c || c.b !== socket.userId || c.bSocket) return;
    c.bSocket = socket.id;
    io.to(c.aSocket).emit("call:accepted", { callId });
    socket.to(c.b).emit("call:ended", { callId, reason: "answered-elsewhere" }); // stop ringing on my other devices
  });

  socket.on("call:decline", ({ callId, reason } = {}) => {
    const c = calls.get(callId);
    if (!c || c.b !== socket.userId) return;
    calls.delete(callId);
    io.to(c.aSocket).emit("call:ended", { callId, reason: reason === "busy" ? "busy" : "declined" });
    socket.to(c.b).emit("call:ended", { callId, reason: "declined-elsewhere" });
  });

  socket.on("call:end", ({ callId, reason } = {}) => {
    const c = calls.get(callId);
    if (!c || (socket.userId !== c.a && socket.userId !== c.b)) return;
    calls.delete(callId);
    if (socket.userId === c.a && !c.bSocket) {
      io.to(c.b).emit("call:ended", { callId, reason: "cancelled" }); // caller hung up while it was ringing
    } else {
      io.to(otherSocketOf(c, socket.userId)).emit("call:ended", { callId, reason: reason || "ended" });
    }
  });

  socket.on("call:signal", ({ callId, data } = {}) => {
    const c = calls.get(callId);
    if (!c || !data) return;
    if (socket.id === c.aSocket && c.bSocket) io.to(c.bSocket).emit("call:signal", { callId, data });
    else if (socket.id === c.bSocket) io.to(c.aSocket).emit("call:signal", { callId, data });
  });

  socket.on("disconnect", () => {
    for (const [callId, c] of calls) {
      if (c.aSocket === socket.id || c.bSocket === socket.id) {
        calls.delete(callId);
        const other = c.aSocket === socket.id ? c.bSocket || c.b : c.aSocket;
        io.to(other).emit("call:ended", { callId, reason: "disconnected" });
      }
    }
  });
};

module.exports = { attach, calls };
