const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const {
  accessChat,
  fetchChats,
  createGroupChat,
  renameGroup,
  addToGroup,
  removeFromGroup,
  createSecretChat,
  acceptSecretChat,
  clearChat,
  deleteChat,
} = require("../controllers/chatController");
const { aiLimiter } = require("../middleware/rateLimits");
const { getBoard, updateNotes, addItem, updateItem, deleteItem } = require("../controllers/boardController");
const { getLastRead, markRead, catchUp } = require("../controllers/catchupController");

const router = express.Router();

router.route("/").post(protect, accessChat); // access chat or create new
router.route("/").get(protect, fetchChats); // fetch all chats
router.route("/group").post(protect, createGroupChat); // creating new group
router.route("/secret").post(protect, createSecretChat); // end-to-end encrypted 1:1 chat
router.route("/rename").put(protect, renameGroup); // renaming existing group
router.route("/groupAdd").put(protect, addToGroup); // adding new user to existing group
router.route("/groupRemove").put(protect, removeFromGroup); // removing user from existing group

// Shared notes + checklist
router.route("/:chatId/board").get(protect, getBoard);
router.route("/:chatId/board/notes").put(protect, updateNotes);
router.route("/:chatId/board/checklist").post(protect, addItem);
router.route("/:chatId/board/checklist/:itemId").put(protect, updateItem).delete(protect, deleteItem);

// Read tracking + smart catch-up
router.route("/:chatId/clear").post(protect, clearChat); // clear chat history (for me)
router.route("/:chatId").delete(protect, deleteChat); // delete chat (for me); groups: leave too
router.route("/:chatId/read").get(protect, getLastRead).post(protect, markRead);
router.route("/:chatId/catchup").post(protect, aiLimiter, catchUp);
router.route("/:chatId/secret/accept").post(protect, acceptSecretChat);

module.exports = router;
