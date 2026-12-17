const express = require("express");
const multer = require("multer");
const asyncHandler = require("express-async-handler");
const rl = require("express-rate-limit");
const { protect } = require("../middleware/authMiddleware");
const fileStore = require("../services/fileStore");

const rateLimit = rl.rateLimit || rl;
const router = express.Router();

const MAX_BYTES = 25 * 1024 * 1024; // 25 MB
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES, files: 1 } });

const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 200,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: req => `upload:${req.user ? req.user._id : "anon"}`,
  message: { message: "Too many uploads this hour — try again later." },
});

// Types the browser may show inline. Everything else (incl. HTML/SVG) downloads instead,
// so an uploaded file can never run scripts on our domain.
const INLINE = /^(image\/(jpeg|png|gif|webp|avif|heic)|video\/(mp4|webm|quicktime|ogg)|audio\/[a-z0-9.+-]+|application\/pdf)$/i;

// POST /api/upload  (multipart field "file")  -> { url, name, size, mime }
router.post(
  "/upload",
  protect,
  uploadLimiter,
  (req, res, next) =>
    upload.single("file")(req, res, err => {
      if (err) {
        res.status(400);
        return next(new Error(err.code === "LIMIT_FILE_SIZE" ? "Files can be up to 25 MB" : "Upload failed"));
      }
      next();
    }),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      res.status(400);
      throw new Error("No file received");
    }
    const mime = (req.file.mimetype || "application/octet-stream").toLowerCase();
    const { token, size } = await fileStore.saveBuffer({
      buffer: req.file.buffer,
      mime,
      originalName: req.file.originalname,
      userId: req.user._id,
    });
    res.status(201).json({
      url: `${fileStore.publicBase(req)}/api/files/${token}`,
      name: req.file.originalname,
      size,
      mime,
    });
  })
);

// GET /api/files/:token — streams a stored file (supports Range, so videos/audio can seek)
router.get(
  "/files/:token",
  asyncHandler(async (req, res) => {
    const { token } = req.params;
    if (!/^[a-f0-9]{48}$/.test(token)) {
      res.status(404);
      throw new Error("Not found");
    }
    const file = await fileStore.findFile(token);
    if (!file) {
      res.status(404);
      throw new Error("Not found");
    }
    const mime = file.contentType || "application/octet-stream";
    const name = (file.metadata && file.metadata.originalName) || "file";
    res.set({
      "Content-Type": mime,
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=31536000, immutable",
      "Cross-Origin-Resource-Policy": "cross-origin", // the front end lives on another domain
      "Content-Disposition": `${INLINE.test(mime) ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(name)}`,
    });

    const total = file.length;
    const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "");
    if (range && total > 0) {
      let start = range[1] ? parseInt(range[1], 10) : total - parseInt(range[2], 10);
      let end = range[1] && range[2] ? parseInt(range[2], 10) : total - 1;
      if (Number.isNaN(start) || start < 0) start = 0;
      end = Math.min(end, total - 1);
      if (start > end) {
        res.status(416).set("Content-Range", `bytes */${total}`).end();
        return;
      }
      res.status(206).set({ "Content-Range": `bytes ${start}-${end}/${total}`, "Content-Length": end - start + 1 });
      fileStore.openStream(token, { start, end: end + 1 }).on("error", () => res.end()).pipe(res);
      return;
    }
    res.set("Content-Length", total);
    fileStore.openStream(token).on("error", () => res.end()).pipe(res);
  })
);

module.exports = router;
