// Built-in file storage in MongoDB (GridFS) — photos, videos, documents, voice notes,
// profile photos and wallpapers work without any extra service.
// (If Cloudinary is configured in the front end, uploads go there instead.)
const crypto = require("crypto");
const mongoose = require("mongoose");

const BUCKET = "uploads";
let bucket = null;

const getBucket = () => {
  if (!bucket) bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: BUCKET });
  return bucket;
};

const newToken = () => crypto.randomBytes(24).toString("hex"); // unguessable file id (48 hex chars)

const saveBuffer = ({ buffer, mime, originalName, userId }) =>
  new Promise((resolve, reject) => {
    const token = newToken();
    const stream = getBucket().openUploadStream(token, {
      contentType: mime,
      metadata: { user: String(userId), originalName: String(originalName || "").slice(0, 200) },
    });
    stream.on("error", reject);
    stream.on("finish", () => resolve({ token, size: buffer.length }));
    stream.end(buffer);
  });

const findFile = async token => {
  const files = await getBucket().find({ filename: token }).limit(1).toArray();
  return files[0] || null;
};

const openStream = (token, range) => getBucket().openDownloadStreamByName(token, range);

// URLs of files we stored ourselves look like  https://<api-host>/api/files/<48 hex>
const FILE_PATH = /^\/api\/files\/[a-f0-9]{48}$/;

// Hosts a forwarded request may legitimately come through: the app's own front end
// (CLIENT_URL, e.g. the dev server at localhost:3000 that proxies /api) or a LAN address in dev.
const clientHosts = () =>
  (process.env.CLIENT_URL || "")
    .split(",")
    .map(o => {
      try {
        return new URL(o.trim()).host;
      } catch (e) {
        return null;
      }
    })
    .filter(Boolean);
const isDevHost = h => process.env.NODE_ENV !== "production" && /^(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/.test(h);
const forwardedHost = req => {
  const h = String(req.get("x-forwarded-host") || "").split(",")[0].trim();
  return h && (clientHosts().includes(h) || isDevHost(h)) ? h : null;
};

// The address people reach the API on. In local dev that's the React dev server
// (which proxies /api), so photo links also work when the app is opened from a phone on Wi-Fi.
const publicBase = req => `${req.protocol}://${forwardedHost(req) || req.get("host")}`;

const isOwnFileUrl = (url, req) => {
  try {
    const u = new URL(url);
    if (!FILE_PATH.test(u.pathname)) return false;
    if (!req) return true;
    return u.host === req.get("host") || u.host === forwardedHost(req) || clientHosts().includes(u.host) || isDevHost(u.host);
  } catch (e) {
    return false;
  }
};

module.exports = { saveBuffer, findFile, openStream, isOwnFileUrl, publicBase, FILE_PATH };
