const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");

const statusSchema = mongoose.Schema(
  {
    emoji: { type: String, default: "" },
    text: { type: String, default: "", trim: true },
    until: { type: Date, default: null }, // null = until cleared
  },
  { _id: false }
);

const userModel = mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    pic: { type: String, default: "" },
    status: { type: statusSchema, default: undefined }, // mood / focus status
    lastSeen: { type: Date, default: null },
    language: { type: String, default: "en" }, // preferred language for translations
    about: { type: String, default: "", trim: true, maxlength: 140 }, // short bio shown on the profile
    // chat background: { kind: "default" | "color" | "gradient" | "image", value, dim (0-0.7) }
    wallpaper: {
      kind: { type: String, enum: ["default", "color", "gradient", "image"], default: "default" },
      value: { type: String, default: "" },
      dim: { type: Number, default: 0 },
    },
    resetTokenHash: { type: String, default: null, select: false },
    resetTokenExpires: { type: Date, default: null, select: false },
  },
  { timestamps: true }
);

userModel.methods.matchPassword = async function (enteredPassword) {
  return bcrypt.compare(enteredPassword, this.password);
};

// Hash the password only when it is new or changed
userModel.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

const User = mongoose.model("User", userModel);

module.exports = User;
