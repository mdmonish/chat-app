const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { createScheduled, listScheduled, cancelScheduled } = require("../controllers/scheduledController");

const router = express.Router();

router.route("/").post(protect, createScheduled);
router.route("/:chatId").get(protect, listScheduled);
router.route("/:id").delete(protect, cancelScheduled);

module.exports = router;
