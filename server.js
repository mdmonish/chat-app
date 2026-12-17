const path = require("path");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const mongoSanitize = require("express-mongo-sanitize");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "../.env") });
dotenv.config(); // also allow backend/.env or platform env vars

const connectDB = require("./config/db");
const User = require("./models/userModel");
const userRoutes = require("./routes/UserRoutes");
const chatRoutes = require("./routes/chatRoutes");
const messageRoutes = require("./routes/messageRoutes");
const scheduledRoutes = require("./routes/scheduledRoutes");
const miscRoutes = require("./routes/miscRoutes");
const mediaRoutes = require("./routes/mediaRoutes");
const fileRoutes = require("./routes/fileRoutes");
const callSignaling = require("./services/callSignaling");
const giphy = require("./services/giphy");
const { notFound, errorHandler } = require("./middleware/errorMiddleware");
const { apiLimiter } = require("./middleware/rateLimits");
const { setIO, emitToUsers } = require("./socket");
const { startScheduler } = require("./services/scheduler");
const presence = require("./services/presence");
const ai = require("./services/ai");
const email = require("./services/email");
const push = require("./services/push");

// Comma-separated list of front-end URLs allowed to call this API,
// e.g. "https://my-chat.netlify.app,http://localhost:3000"
const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:3000")
  .split(",")
  .map(o => o.trim().replace(/\/$/, ""))
  .filter(Boolean);

const corsOptions = {
  origin: (origin, cb) => {
    // allow server-to-server / curl / same-origin requests (no Origin header)
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    // allow Netlify deploy previews of an allowed site
    if (
      allowedOrigins.some(
        o => o.endsWith(".netlify.app") && origin.endsWith("--" + o.replace(/^https?:\/\//, ""))
      )
    )
      return cb(null, true);
    return cb(null, false); // not allowed: no CORS headers, browser blocks it
  },
  credentials: true,
};

const app = express();
app.set("trust proxy", 1); // Render / Netlify sit behind a proxy (needed for per-IP rate limits)
app.use(helmet());
app.use(cors(corsOptions));
app.use(express.json({ limit: "200kb" }));
app.use(mongoSanitize()); // strips "$" / "." keys so request bodies can't inject Mongo operators

app.get("/", (req, res) => res.send("Chat API is running"));
app.get("/api/health", (req, res) => res.json({ status: "ok" }));
// Tells the front end which optional features this server has enabled
app.get("/api/config", (req, res) =>
  res.json({
    catchup: ai.isEnabled(),
    translate: ai.isEnabled(),
    passwordReset: email.isEnabled(),
    pushPublicKey: push.isEnabled() ? process.env.VAPID_PUBLIC_KEY : null,
    gifs: giphy.isEnabled(),
    languages: ai.LANGUAGE_NAMES,
  })
);

app.use("/api", apiLimiter);
app.use("/api/user", userRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/message", messageRoutes);
app.use("/api/scheduled", scheduledRoutes);
app.use("/api", miscRoutes);
app.use("/api", mediaRoutes);
app.use("/api", fileRoutes);

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5001;

const announcePresence = async (userId, online, lastSeen) => {
  try {
    const contacts = await presence.contactsOf(userId);
    emitToUsers(contacts, "presence", { userId: String(userId), online, lastSeen: lastSeen || null });
  } catch (err) {
    console.error("Presence error:", err.message);
  }
};

const start = async () => {
  await connectDB();
  const server = app.listen(PORT, () => console.log(`Server started on PORT ${PORT}`));

  const io = require("socket.io")(server, {
    pingTimeout: 60000,
    cors: corsOptions,
  });
  setIO(io);
  if (process.env.DISABLE_SCHEDULER !== "true") startScheduler();

  io.on("connection", socket => {
    callSignaling.attach(io, socket);
    socket.on("setup", userData => {
      if (!userData || !userData._id || socket.userId) return;
      socket.userId = String(userData._id);
      socket.userName = String(userData.name || "Someone").slice(0, 60);
      socket.userPic = /^https:\/\//.test(String(userData.pic || "")) ? String(userData.pic) : "";
      socket.join(socket.userId);
      socket.emit("connected");
      if (presence.connect(socket.userId)) announcePresence(socket.userId, true);
    });

    socket.on("join chat", room => {
      if (socket.currentRoom) socket.leave(socket.currentRoom);
      socket.currentRoom = room;
      socket.join(room);
    });

    // typing indicators carry who is typing (for "Rahul is typing…" in groups)
    const typingPayload = room => ({ room, user: { _id: socket.userId, name: socket.userName } });
    socket.on("typing", room => socket.in(room).emit("typing", typingPayload(room)));
    socket.on("stop typing", room => socket.in(room).emit("stop typing", typingPayload(room)));

    socket.on("new message", newMessage => {
      const chat = newMessage && newMessage.chat;
      if (!chat || !chat.users) return;
      chat.users.forEach(user => {
        const id = user._id || user;
        if (String(id) === String(newMessage.sender._id)) return;
        socket.in(String(id)).emit("message received", newMessage);
      });
    });

    // a message changed (e.g. reactions) -> tell the other members
    socket.on("message updated", message => {
      const chat = message && message.chat;
      if (!chat || !chat.users) return;
      chat.users.forEach(user => {
        const id = String(user._id || user);
        if (id === String(socket.userId)) return;
        socket.in(id).emit("message updated", message);
      });
    });

    socket.on("disconnect", async () => {
      if (!socket.userId) return;
      socket.leave(socket.userId);
      if (presence.disconnect(socket.userId)) {
        const lastSeen = new Date();
        await User.updateOne({ _id: socket.userId }, { lastSeen }).catch(() => {});
        announcePresence(socket.userId, false, lastSeen);
      }
    });
  });

  return server;
};

if (require.main === module) start();

module.exports = { app, start };
