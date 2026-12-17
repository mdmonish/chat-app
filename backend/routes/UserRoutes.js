const express = require("express");
const {
  registerUserApi,
  authUser,
  allUsers,
  updateStatus,
  updateProfile,
  changePassword,
  forgotPassword,
  resetPassword,
  getPresence,
} = require("../controllers/userControllers");
const { protect } = require("../middleware/authMiddleware");
const { authLimiter } = require("../middleware/rateLimits");

const router = express.Router();

router.route("/").post(authLimiter, registerUserApi);
router.post("/login", authLimiter, authUser);
router.post("/forgot", authLimiter, forgotPassword);
router.post("/reset", authLimiter, resetPassword);
router.route("/").get(protect, allUsers); // search users
router.route("/status").put(protect, updateStatus); // mood / focus status
router.route("/profile").put(protect, updateProfile);
router.route("/password").put(protect, authLimiter, changePassword);
router.route("/presence").get(protect, getPresence);

module.exports = router;
