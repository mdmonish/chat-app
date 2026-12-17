const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { aiLimiter } = require("../middleware/rateLimits");
const {
  sendMessage,
  allMessages,
  getThread,
  editMessage,
  deleteMessage,
  reactToMessage,
  votePoll,
  markSeen,
  translateMessage,
  searchChat,
  searchAll,
} = require("../controllers/messageController");

const router = express.Router();

router.route("/").post(protect, sendMessage); // text / poll / voice / image / file / secret
router.route("/seen").post(protect, markSeen); // "disappear after seen" moments
router.route("/search").get(protect, searchAll); // ?q=  across all chats
router.route("/:chatId/search").get(protect, searchChat); // ?q=  inside one chat
router.route("/:chatId").get(protect, allMessages); // ?before=&limit=
router.route("/:messageId").put(protect, editMessage).delete(protect, deleteMessage);
router.route("/:messageId/thread").get(protect, getThread);
router.route("/:messageId/react").put(protect, reactToMessage);
router.route("/:messageId/vote").put(protect, votePoll);
router.route("/:messageId/translate").post(protect, aiLimiter, translateMessage);

module.exports = router;
