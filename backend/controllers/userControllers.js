const crypto = require("crypto");
const asyncHandler = require("express-async-handler");
const User = require("../models/userModel");
const Chat = require("../models/chatModel");
const generateToken = require("../config/generateToken");
const { emitToUsers } = require("../socket");
const presence = require("../services/presence");
const email = require("../services/email");
const ai = require("../services/ai");
const fileStore = require("../services/fileStore");

const WALLPAPER_GRADIENTS = ["dawn", "ocean", "mint", "dusk", "sand", "night"];
const isImageUrl = (url, req) => /^https:\/\/res\.cloudinary\.com\//.test(url) || fileStore.isOwnFileUrl(url, req) || /^https:\/\//.test(url);

const toAuthJson = user => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  pic: user.pic,
  status: user.status,
  language: user.language || "en",
  about: user.about || "",
  wallpaper: user.wallpaper || { kind: "default", value: "", dim: 0 },
  token: generateToken(user._id),
});

// POST /api/user  — register
const registerUserApi = asyncHandler(async (req, res) => {
  const { name, email, password, pic } = req.body;

  if (!name || !email || !password) {
    res.status(400);
    throw new Error("Please enter all the fields");
  }
  if (password.length < 6) {
    res.status(400);
    throw new Error("Password must be at least 6 characters");
  }

  const userExists = await User.findOne({ email: email.toLowerCase().trim() });
  if (userExists) {
    res.status(400);
    throw new Error("An account with this email already exists");
  }

  const user = await User.create({ name, email, password, pic });
  res.status(201).json(toAuthJson(user));
});

// POST /api/user/login
const authUser = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    res.status(400);
    throw new Error("Please enter email and password");
  }

  const user = await User.findOne({ email: email.toLowerCase().trim() });
  if (user && (await user.matchPassword(password))) {
    return res.json(toAuthJson(user));
  }
  res.status(401);
  throw new Error("Invalid email or password");
});

// GET /api/user?search=name
const allUsers = asyncHandler(async (req, res) => {
  const search = (req.query.search || "").trim();
  // escape regex special characters so input like "a+" doesn't crash
  const safe = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const keyword = safe
    ? {
        $or: [
          { name: { $regex: safe, $options: "i" } },
          { email: { $regex: safe, $options: "i" } },
        ],
      }
    : {};

  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
  const users = await User.find({ ...keyword, _id: { $ne: req.user._id } })
    .select("name email pic status about lastSeen")
    .sort({ name: 1 })
    .limit(limit);
  res.send(users);
});

// PUT /api/user/status   body: { emoji, text, until }  (send {} or { clear: true } to clear)
const updateStatus = asyncHandler(async (req, res) => {
  const { emoji = "", text = "", until = null, clear } = req.body || {};
  const user = await User.findById(req.user._id);

  if (clear || (!emoji && !String(text).trim())) {
    user.status = undefined;
  } else {
    const untilDate = until ? new Date(until) : null;
    if (untilDate && (Number.isNaN(untilDate.getTime()) || untilDate <= new Date())) {
      res.status(400);
      throw new Error("Status end time must be in the future");
    }
    if (String(emoji).length > 8 || String(text).length > 80) {
      res.status(400);
      throw new Error("Status is too long (max 80 characters)");
    }
    user.status = { emoji: String(emoji), text: String(text).trim(), until: untilDate };
  }
  await user.save();

  // let everyone who shares a chat with this user see the new status
  const chats = await Chat.find({ users: user._id }).select("users");
  const people = chats.flatMap(c => c.users);
  const publicUser = { _id: user._id, name: user.name, email: user.email, pic: user.pic, status: user.status || null };
  emitToUsers(people, "user updated", publicUser, user._id);

  res.json(publicUser);
});

const publicUser = user => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  pic: user.pic,
  status: user.status || null,
  language: user.language || "en",
  about: user.about || "",
});

// tell everyone who shares a chat with this user about their new name/photo/status
const broadcastUser = async user => {
  const people = await presence.contactsOf(user._id);
  emitToUsers(people, "user updated", publicUser(user));
};

// PUT /api/user/profile   body: { name?, pic?, language?, about?, wallpaper? }
const updateProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  const { name, pic, language, about, wallpaper } = req.body || {};
  if (name !== undefined) {
    const n = String(name).trim();
    if (!n || n.length > 60) {
      res.status(400);
      throw new Error("Name must be 1 to 60 characters");
    }
    user.name = n;
  }
  if (pic !== undefined) {
    const p = String(pic || "");
    if (p && !isImageUrl(p, req)) {
      res.status(400);
      throw new Error("Profile photo must be an https URL");
    }
    user.pic = p;
  }
  if (language !== undefined) {
    if (!ai.LANGUAGE_NAMES[language]) {
      res.status(400);
      throw new Error("Unsupported language");
    }
    user.language = language;
  }
  if (about !== undefined) {
    user.about = String(about || "").trim().slice(0, 140);
  }
  if (wallpaper !== undefined) {
    const w = wallpaper || {};
    const kind = ["default", "color", "gradient", "image"].includes(w.kind) ? w.kind : "default";
    let value = String(w.value || "");
    if (kind === "color" && !/^#[0-9a-fA-F]{6}$/.test(value)) value = "#EDF2F7";
    if (kind === "gradient" && !WALLPAPER_GRADIENTS.includes(value)) value = "ocean";
    if (kind === "image" && !isImageUrl(value, req)) {
      res.status(400);
      throw new Error("Wallpaper image must be an uploaded photo");
    }
    if (kind === "default") value = "";
    user.wallpaper = { kind, value, dim: Math.min(Math.max(Number(w.dim) || 0, 0), 0.7) };
  }
  await user.save();
  await broadcastUser(user);
  res.json({ ...publicUser(user), wallpaper: user.wallpaper });
});

// PUT /api/user/password   body: { currentPassword, newPassword }
const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  const user = await User.findById(req.user._id);
  if (!currentPassword || !(await user.matchPassword(currentPassword))) {
    res.status(400);
    throw new Error("Your current password is incorrect");
  }
  if (!newPassword || String(newPassword).length < 6) {
    res.status(400);
    throw new Error("New password must be at least 6 characters");
  }
  user.password = String(newPassword);
  await user.save();
  res.json({ message: "Password changed" });
});

const hashToken = token => crypto.createHash("sha256").update(token).digest("hex");
const RESET_TTL_MS = 30 * 60 * 1000;

// POST /api/user/forgot   body: { email }
// Always answers the same way, so nobody can find out which emails have accounts.
const forgotPassword = asyncHandler(async (req, res) => {
  if (!email.isEnabled()) {
    res.status(503);
    throw new Error("Password reset isn't set up on this server");
  }
  const address = String((req.body && req.body.email) || "").toLowerCase().trim();
  const generic = { message: "If an account exists for that email, a reset link is on its way." };
  if (!address) return res.json(generic);

  const user = await User.findOne({ email: address });
  if (user) {
    const token = crypto.randomBytes(32).toString("hex");
    await User.updateOne(
      { _id: user._id },
      { resetTokenHash: hashToken(token), resetTokenExpires: new Date(Date.now() + RESET_TTL_MS) }
    );
    const appUrl = (process.env.APP_URL || (process.env.CLIENT_URL || "").split(",")[0] || "http://localhost:3000").replace(/\/$/, "");
    const link = `${appUrl}/reset-password?token=${token}`;
    try {
      await email.sendEmail({
        to: user.email,
        subject: "Reset your Chat App password",
        text: `Hi ${user.name},\n\nReset your password here (valid for 30 minutes):\n${link}\n\nIf you didn't ask for this, you can ignore this email.`,
        html: `<p>Hi ${user.name.replace(/[<>&]/g, "")},</p><p><a href="${link}">Reset your password</a> (valid for 30 minutes).</p><p>If you didn't ask for this, you can ignore this email.</p>`,
      });
    } catch (err) {
      console.error(err.message);
    }
  }
  res.json(generic);
});

// POST /api/user/reset   body: { token, password }
const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body || {};
  if (!token || !password || String(password).length < 6) {
    res.status(400);
    throw new Error("A valid link and a password of at least 6 characters are required");
  }
  const user = await User.findOne({
    resetTokenHash: hashToken(String(token)),
    resetTokenExpires: { $gt: new Date() },
  }).select("+resetTokenHash +resetTokenExpires");
  if (!user) {
    res.status(400);
    throw new Error("This reset link is invalid or has expired");
  }
  user.password = String(password);
  user.resetTokenHash = null;
  user.resetTokenExpires = null;
  await user.save();
  res.json(toAuthJson(user));
});

// GET /api/user/presence -> { online: [ids] } for people you chat with
const getPresence = asyncHandler(async (req, res) => {
  const contacts = await presence.contactsOf(req.user._id);
  res.json({ online: contacts.filter(id => presence.isOnline(id)) });
});

module.exports = {
  registerUserApi,
  authUser,
  allUsers,
  updateStatus,
  updateProfile,
  changePassword,
  forgotPassword,
  resetPassword,
  getPresence,
};
