// Browser push notifications (Web Push + VAPID). Enabled when VAPID keys are set.
const webpush = require("web-push");
const PushSubscription = require("../models/pushSubscriptionModel");
const presence = require("./presence");

const isEnabled = () => Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
let configured = false;

const configure = () => {
  if (configured) return;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:admin@example.com",
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );
  configured = true;
};

const notifyUsers = async (userIds, payload) => {
  if (!isEnabled() || !userIds.length) return;
  configure();
  const subs = await PushSubscription.find({ user: { $in: userIds } });
  await Promise.all(
    subs.map(s =>
      webpush
        .sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(payload), { TTL: 3600 })
        .catch(async err => {
          // subscription expired or was revoked in the browser
          if (err.statusCode === 404 || err.statusCode === 410) await PushSubscription.deleteOne({ _id: s._id });
        })
    )
  );
};

const previewOf = message => {
  if (message.disappear) return "⏱ Disappearing message";
  return message.content || "New message";
};

// Notify members who are NOT currently online
const notifyNewMessage = async message => {
  try {
    if (!isEnabled() || !message || !message.chat) return;
    const chat = message.chat;
    const senderId = String(message.sender._id || message.sender);
    const offline = (chat.users || [])
      .map(u => String(u._id || u))
      .filter(id => id !== senderId && !presence.isOnline(id));
    if (!offline.length) return;
    const senderName = (message.sender && message.sender.name) || "Someone";
    await notifyUsers(offline, {
      title: chat.isGroupChat ? `${senderName} · ${chat.chatName}` : senderName,
      body: previewOf(message).slice(0, 140),
      tag: String(chat._id),
      url: "/chats",
    });
  } catch (err) {
    console.error("Push failed:", err.message);
  }
};

module.exports = { isEnabled, notifyUsers, notifyNewMessage };
