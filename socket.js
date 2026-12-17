// Shared access to the Socket.io server so controllers can push events.
let io = null;

const setIO = instance => {
  io = instance;
};

// Emit to each user's personal room (rooms are named by user id)
const emitToUsers = (users, event, payload, exceptUserId) => {
  if (!io || !users) return;
  const sent = new Set();
  users.forEach(u => {
    const id = String((u && (u._id || u)) || "");
    if (!id || sent.has(id) || (exceptUserId && id === String(exceptUserId))) return;
    sent.add(id);
    io.to(id).emit(event, payload);
  });
};

module.exports = { setIO, emitToUsers };
