const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { registerKey } = require("../controllers/keysController");
const { subscribe, unsubscribe } = require("../controllers/pushController");

const router = express.Router();

router.post("/keys", protect, registerKey); // device public key for secret chats
router.post("/push/subscribe", protect, subscribe);
router.post("/push/unsubscribe", protect, unsubscribe);

module.exports = router;
