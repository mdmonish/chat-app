export const getOtherUser = (loggedUser, users = []) =>
  users.find(u => u && loggedUser && u._id !== loggedUser._id) ||
  users[0] ||
  {};

export const getChatName = (loggedUser, chat) => {
  if (!chat) return "";
  if (chat.isGroupChat) return chat.chatName;
  return getOtherUser(loggedUser, chat.users).name || "Unknown user";
};

export const getChatPic = (loggedUser, chat) =>
  chat && !chat.isGroupChat ? getOtherUser(loggedUser, chat.users).pic : undefined;

export const isGroupAdmin = (chat, user) => {
  const admin = chat && chat.groupAdmin;
  if (!admin || !user) return false;
  return String(admin._id || admin) === String(user._id);
};

const toDate = d => (d ? new Date(d) : null);

export const isSameDay = (a, b) => {
  const x = toDate(a);
  const y = toDate(b);
  return !!x && !!y && x.toDateString() === y.toDateString();
};

export const formatTime = d => {
  const date = toDate(d);
  return date
    ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : "";
};

export const formatDayLabel = d => {
  const date = toDate(d);
  if (!date) return "";
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);
  if (isSameDay(date, today)) return "Today";
  if (isSameDay(date, yesterday)) return "Yesterday";
  if (isSameDay(date, tomorrow)) return "Tomorrow";
  const diffDays = (date - today) / 86400000;
  if (diffDays > 0 && diffDays < 6) return date.toLocaleDateString([], { weekday: "long" });
  return date.toLocaleDateString([], {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

export const formatListTime = d => {
  const date = toDate(d);
  if (!date) return "";
  const now = new Date();
  if (isSameDay(date, now)) return formatTime(date);
  const diffDays = (now - date) / 86400000;
  if (diffDays < 2 && formatDayLabel(date) === "Yesterday") return "Yesterday";
  if (diffDays < 7) return date.toLocaleDateString([], { weekday: "long" });
  return date.toLocaleDateString();
};

const NAME_COLORS = ["#06cf9c", "#d3396d", "#7f66ff", "#e26b2c", "#1f7aec", "#a5b337", "#c4532d", "#3b82a0"];
export const nameColor = id => {
  const s = String(id || "");
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return NAME_COLORS[h % NAME_COLORS.length];
};

export const getErrorMessage = err =>
  (err && err.response && err.response.data && err.response.data.message) ||
  (err && err.message) ||
  "Something went wrong";

// ---- Mood / focus status ----
export const activeStatus = person => {
  const s = person && person.status;
  if (!s || (!s.emoji && !s.text)) return null;
  if (s.until && new Date(s.until) <= new Date()) return null;
  return s;
};

export const formatStatus = (status, { withUntil = true } = {}) => {
  if (!status) return "";
  const main = [status.emoji, status.text].filter(Boolean).join(" ");
  if (!withUntil || !status.until) return main;
  const until = new Date(status.until);
  const sameDay = isSameDay(until, new Date());
  const when = sameDay ? formatTime(until) : `${until.toLocaleDateString([], { weekday: "short" })} ${formatTime(until)}`;
  return `${main} · until ${when}`;
};

// ---- Voice notes ----
export const formatDuration = seconds => {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

// ---- Disappearing moments ----
export const isExpired = (message, now = Date.now()) =>
  Boolean(message && message.expiresAt && new Date(message.expiresAt).getTime() <= now);

export const timeLeftLabel = (expiresAt, now = Date.now()) => {
  const ms = new Date(expiresAt).getTime() - now;
  if (ms <= 0) return "disappearing…";
  const min = Math.ceil(ms / 60000);
  if (min < 60) return `${min} min left`;
  const hrs = Math.round(min / 60);
  if (hrs < 48) return `${hrs} h left`;
  return `${Math.round(hrs / 24)} days left`;
};

export const DISAPPEAR_OPTIONS = [
  { key: "off", label: "Off", value: null },
  { key: "seen", label: "After it's seen", short: "after seen", value: { mode: "seen" } },
  { key: "1h", label: "After 1 hour", short: "1 hour", value: { mode: "timer", seconds: 3600 } },
  { key: "24h", label: "After 24 hours", short: "24 hours", value: { mode: "timer", seconds: 86400 } },
  { key: "7d", label: "After 7 days", short: "7 days", value: { mode: "timer", seconds: 604800 } },
];

// Short preview for a message (reply quotes, notifications)
export const messagePreview = (m, secretTexts) => {
  if (!m) return "";
  if (m.type === "voice") return m.transcript ? `🎤 ${m.transcript}` : "🎤 Voice message";
  if (m.type === "secret" && secretTexts && secretTexts[m._id]) return secretTexts[m._id];
  return m.content || "";
};


// ---- Presence ----
export const lastSeenLabel = lastSeen => {
  if (!lastSeen) return "";
  const d = new Date(lastSeen);
  const day = formatDayLabel(d);
  return `last seen ${day === "Today" || day === "Yesterday" ? day.toLowerCase() : day} at ${formatTime(d)}`;
};

// ---- Attachments ----
export const formatBytes = n => {
  const b = Number(n) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
};

// Cloudinary resizes on the fly when a transformation is added to the URL
export const thumbUrl = (url, width = 600) =>
  url && url.includes("/image/upload/") ? url.replace("/image/upload/", `/image/upload/c_limit,w_${width},q_auto,f_auto/`) : url;

export const fileExtension = name => {
  const m = String(name || "").match(/\.([a-z0-9]{1,5})$/i);
  return m ? m[1].toUpperCase() : "FILE";
};
