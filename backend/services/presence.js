// Who is online right now (in memory; one server instance).
const Chat = require("../models/chatModel");

const online = new Map(); // userId -> number of open connections

const isOnline = id => (online.get(String(id)) || 0) > 0;

// returns true when this is the user's first connection (they just came online)
const connect = id => {
  const key = String(id);
  const n = (online.get(key) || 0) + 1;
  online.set(key, n);
  return n === 1;
};

// returns true when the user's last connection closed (they just went offline)
const disconnect = id => {
  const key = String(id);
  const n = (online.get(key) || 1) - 1;
  if (n <= 0) {
    online.delete(key);
    return true;
  }
  online.set(key, n);
  return false;
};

// everyone who shares at least one chat with this user
const contactsOf = async userId => {
  const chats = await Chat.find({ users: userId }).select("users");
  const ids = new Set();
  chats.forEach(c => c.users.forEach(u => String(u) !== String(userId) && ids.add(String(u))));
  return [...ids];
};

module.exports = { isOnline, connect, disconnect, contactsOf };
